import path from "node:path";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import type { FindFaces } from "@packages/faces/face";
import { cutRecording, type Clip } from "@packages/render/clip";
import { FPS } from "@packages/render/format";
import { prepareClip } from "@packages/render/prepare-clip";
import type { Reel, Shot } from "@packages/render/reel";
import { renderReel } from "@packages/render/render-reel";
import { reelTimeline, toSeconds } from "@packages/render/timeline";
import { extractAudioClip } from "@packages/render/video-audio";
import { mustFindEpisode } from "../episodes/must-find-episode";
import type { Problem } from "../problem";
import { runAbortable } from "../run-abortable";
import { sourceLanguage } from "../scripts/spoken-script";
import { mustFindStory } from "../stories/must-find-story";
import { mustEpisodeLanguage } from "../stories/story-languages";
import type { CutRecording } from "../voice/check-recording";
import { createPartCutter } from "../voice/cut-part";
import { aimCamera } from "./aim-camera";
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
  /** Finds who is speaking, for a story whose camera follows them. */
  findFaces?: FindFaces | undefined;
  folders: {
    audio?: string | undefined;
    /** Holds the clips of Flow scenes. */
    clips?: string | undefined;
    fonts: string;
    pictures: string;
    recordings: string;
    videos: string;
  };
  onChange: (job: VideoJob) => void;
  prepare?: typeof prepareClip;
  render?: typeof renderReel;
  /** Folder holding saved shot videos for video episodes. */
  takesFolder?: () => string | undefined;
}

const BUSY = "StoryPilot is already making a video. Wait, or stop it.";

/** Makes one video at a time, from the approved pictures and recordings of an episode. */
export const createVideoMaker = ({
  cut = cutRecording,
  db,
  findFaces,
  folders,
  onChange,
  prepare = prepareClip,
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
    collectReel(
      db,
      episodeId,
      folders.pictures,
      language,
      folders.audio,
      takesFolder?.(),
      folders.clips,
    );

  const ofLanguage = (episodeId: EpisodeId, language?: Language) => {
    const source = sourceLanguage(db, episodeId);
    const wanted = language ?? source;
    mustEpisodeLanguage(db, episodeId, wanted);
    return { isSource: wanted === source, language: wanted };
  };

  /** The sound of every shot, and the reel with its clips trimmed to what is used of them. */
  const collectVoice = async (
    episodeId: EpisodeId,
    { clips, coveredParts, reel, sceneParts, vote }: ReadyReel,
    workDir: string,
    signal: AbortSignal,
  ) => {
    const spoken: Clip[] = [];
    for (const [index, part] of sceneParts.entries()) {
      // What only a clip says is not cut, but its lines still count.
      spoken.push(
        ...(coveredParts.has(index)
          ? part.lines.map((): Clip => ({
              samples: new Float32Array(0),
              spans: [],
              style: "",
              text: "",
            }))
          : await cutPart(episodeId, part, signal)),
      );
    }
    const [card] = await cutPart(episodeId, vote, signal);
    if (!card) {
      throw new Error(
        vote.title === "Vote" ? "The vote card has no narration" : "The end card has no narration",
      );
    }
    // A part can begin or end inside a shot, so each shot takes as many clips as it has lines.
    const shots: Clip[][] = [];
    const reelShots: Shot[] = [];
    for (const [index, shot] of reel.shots.entries()) {
      const tts = spoken.splice(0, shot.lines.length);
      const flow = clips.get(index);
      if (flow) {
        const output = path.join(workDir, `flow-${String(index + 1)}.mp4`);
        const { frames, samples, spans } = await prepare({
          endSeconds: flow.trimEndSeconds,
          file: flow.file,
          fps: reel.fps ?? FPS,
          output,
          signal,
          startSeconds: flow.trimStartSeconds,
        });
        shots.push([{ samples, spans, style: "", text: shot.lines.join(" ") }]);
        reelShots.push({ ...shot, clipFrames: frames, video: output });
        continue;
      }
      reelShots.push(shot);
      if (shot.useVideoAudio && shot.video) {
        const text = shot.lines.join(" ");
        const style = tts[0]?.style ?? "";
        shots.push([await extractAudioClip(shot.video, text, style, signal)]);
      } else {
        shots.push(tts);
      }
    }
    return { reel: { ...reel, shots: reelShots }, voice: { card, shots } };
  };

  const mustFitLength = (
    episodeId: EpisodeId,
    voice: { card: Clip; shots: readonly (readonly Clip[])[] },
    reel: Reel,
  ): void => {
    const episode = mustFindEpisode(db, episodeId);
    const { maxSeconds } = mustFindStory(db, episode.storyId);
    const timeline = reelTimeline(reel, voice);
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
      const collected = await collectVoice(episodeId, ready, workDir, signal);
      const { voice } = collected;
      mustFitLength(episodeId, voice, collected.reel);
      const reel =
        findFaces && ready.spokenShots
          ? await aimCamera(collected.reel, ready.spokenShots, findFaces, signal)
          : collected.reel;
      const output = path.join(workDir, "video.mp4");
      await render(
        reel,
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
