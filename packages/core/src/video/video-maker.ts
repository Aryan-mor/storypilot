import path from "node:path";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import { cutRecording, type Clip } from "@packages/render/clip";
import { SAMPLE_RATE } from "@packages/render/format";
import { renderReel } from "@packages/render/render-reel";
import { buildTimeline, toSeconds } from "@packages/render/timeline";
import { extractAudioClip } from "@packages/render/video-audio";
import { mustFindEpisode } from "../episodes/must-find-episode";
import type { Problem } from "../problem";
import { runAbortable } from "../run-abortable";
import { sourceLanguage } from "../scripts/spoken-script";
import { mustFindStory } from "../stories/must-find-story";
import { mustEpisodeLanguage } from "../stories/story-languages";
import type { CutRecording } from "../voice/check-recording";
import { createPartCutter } from "../voice/cut-part";
import { collectReel, type ReadyReel } from "./collect-reel";
import {
  findVideo,
  keepVideo,
  newWorkFolder,
  removeLeftovers,
  removeWorkFolder,
  type VideoFile,
} from "./video-files";

export type VideoJob =
  | { done: number; episodeId: EpisodeId; language: Language; state: "making"; total: number }
  | { episodeId: EpisodeId; language: Language; problem: string; state: "failed" }
  | { state: "idle" };

export interface VideoState {
  job: VideoJob;
  /** What is still missing to make it. */
  missing: string[];
  /** `isCurrent` is false when something changed since the video was made. */
  video: { isCurrent: boolean; key: string; madeAt: number } | null;
}

export interface VideoMaker {
  /** The file of the video of an episode, current or not. */
  find: (episodeId: EpisodeId, language?: Language) => Promise<VideoFile | undefined>;
  make: (episodeId: EpisodeId, language?: Language) => Problem | { ok: true };
  read: (episodeId: EpisodeId, language?: Language) => Promise<VideoState>;
  removeLeftovers: () => Promise<void>;
  stop: () => void;
}

interface VideoMakerOptions {
  cut?: CutRecording;
  db: Database;
  folders: {
    audio?: string | undefined;
    fonts: string;
    pictures: string;
    recordings: string;
    videos: string;
  };
  onChange: (job: VideoJob) => void;
  render?: typeof renderReel;
  /** Folder holding saved shot videos for video episodes. */
  takesFolder?: () => string | undefined;
}

const BUSY = "StoryPilot is already making a video. Wait, or stop it.";

/** Makes one video at a time, from the approved pictures and recordings of an episode. */
export const createVideoMaker = ({
  cut = cutRecording,
  db,
  folders,
  onChange,
  render = renderReel,
  takesFolder,
}: VideoMakerOptions): VideoMaker => {
  const cutPart = createPartCutter({ cut, db, folder: folders.recordings });
  let job: VideoJob = { state: "idle" };
  let cancel: (() => void) | undefined;

  const show = (next: VideoJob): void => {
    job = next;
    onChange(next);
  };

  const end = (next: VideoJob): void => {
    cancel = undefined;
    show(next);
  };

  const collect = (episodeId: EpisodeId, language?: Language) =>
    collectReel(db, episodeId, folders.pictures, language, folders.audio, takesFolder?.());

  const ofLanguage = (episodeId: EpisodeId, language?: Language) => {
    const source = sourceLanguage(db, episodeId);
    const wanted = language ?? source;
    mustEpisodeLanguage(db, episodeId, wanted);
    return { isSource: wanted === source, language: wanted };
  };

  const collectVoice = async (
    episodeId: EpisodeId,
    { reel, sceneParts, vote }: ReadyReel,
    signal: AbortSignal,
  ) => {
    const spoken: Clip[] = [];
    for (const part of sceneParts) {
      spoken.push(...(await cutPart(episodeId, part, signal)));
    }
    const [card] = await cutPart(episodeId, vote, signal);
    if (!card) {
      throw new Error(
        vote.title === "Vote" ? "The vote card has no narration" : "The end card has no narration",
      );
    }
    // A part can begin or end inside a shot, so each shot takes as many clips as it has lines.
    const shots: Clip[][] = [];
    for (const shot of reel.shots) {
      const tts = spoken.splice(0, shot.lines.length);
      if (shot.useVideoAudio && shot.video) {
        const text = shot.lines.join(" ");
        const style = tts[0]?.style ?? "";
        shots.push([await extractAudioClip(shot.video, text, style, signal)]);
      } else {
        shots.push(tts);
      }
    }
    return { card, shots };
  };

  const mustFitLength = (
    episodeId: EpisodeId,
    voice: { card: Clip; shots: readonly (readonly Clip[])[] },
    reel: ReadyReel["reel"],
  ): void => {
    const episode = mustFindEpisode(db, episodeId);
    const { maxSeconds } = mustFindStory(db, episode.storyId);
    const secondsOf = ({ samples }: Clip): number => samples.length / SAMPLE_RATE;
    const timeline = buildTimeline(
      voice.shots.map((clips) => clips.map(secondsOf)),
      secondsOf(voice.card),
      reel.cardLead,
      { fps: reel.fps, lineGapMs: reel.lineGapMs, pace: reel.pace },
    );
    const seconds = toSeconds(timeline.totalFrames, reel.fps);
    if (seconds > maxSeconds) {
      throw new Error(
        `The finished video is ${seconds.toFixed(1)} seconds. This story allows at most ${String(maxSeconds)} seconds, including the end card.`,
      );
    }
  };

  const makeVideo = async (
    episodeId: EpisodeId,
    ready: ReadyReel,
    signal: AbortSignal,
  ): Promise<void> => {
    const workDir = await newWorkFolder(folders.videos);
    try {
      const voice = await collectVoice(episodeId, ready, signal);
      mustFitLength(episodeId, voice, ready.reel);
      const output = path.join(workDir, "video.mp4");
      await render(
        ready.reel,
        voice,
        { audioDir: folders.audio, fontsDir: folders.fonts, output, workDir },
        {
          onPiece: (done, total) => {
            if (!signal.aborted) {
              show({ done, episodeId, language: ready.language, state: "making", total });
            }
          },
          signal,
        },
      );
      signal.throwIfAborted();
      // The episode can be deleted while its video is made.
      mustFindEpisode(db, episodeId);
      const source = sourceLanguage(db, episodeId);
      await keepVideo(
        folders.videos,
        episodeId,
        ready.key,
        output,
        ready.language,
        ready.language === source,
      );
    } finally {
      await removeWorkFolder(workDir);
    }
  };

  return {
    find: (episodeId, language) => {
      const { isSource, language: wanted } = ofLanguage(episodeId, language);
      return findVideo(
        folders.videos,
        episodeId,
        collect(episodeId, wanted).ready?.key,
        wanted,
        isSource,
      );
    },
    make: (episodeId, language) => {
      if (cancel) {
        return { ok: false, problem: BUSY };
      }
      const { language: wanted } = ofLanguage(episodeId, language);
      const { missing, ready } = collect(episodeId, wanted);
      if (!ready) {
        return { ok: false, problem: missing.join(". ") };
      }
      // The vote card is a picture too.
      show({
        done: 0,
        episodeId,
        language: wanted,
        state: "making",
        total: ready.reel.shots.length + 1,
      });
      cancel = runAbortable(
        (signal) => makeVideo(episodeId, ready, signal),
        () => {
          end({ state: "idle" });
        },
        (problem) => {
          end({ episodeId, language: wanted, problem, state: "failed" });
        },
      );
      return { ok: true };
    },
    read: async (episodeId, language) => {
      const { isSource, language: wanted } = ofLanguage(episodeId, language);
      const { missing, ready } = collect(episodeId, wanted);
      const file = await findVideo(folders.videos, episodeId, ready?.key, wanted, isSource);
      const video = file
        ? { isCurrent: file.key === ready?.key, key: file.key, madeAt: file.madeAt }
        : null;
      return { job, missing, video };
    },
    removeLeftovers: () => removeLeftovers(folders.videos),
    stop: () => {
      if (cancel) {
        cancel();
        end({ state: "idle" });
      }
    },
  };
};
