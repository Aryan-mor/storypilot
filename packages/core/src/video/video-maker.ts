import path from "node:path";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import { saveRecordingFiles } from "@packages/db/recordings/query";
import { cutRecording, type Clip } from "@packages/render/clip";
import { SAMPLE_RATE } from "@packages/render/format";
import { renderReel } from "@packages/render/render-reel";
import { buildTimeline, toSeconds } from "@packages/render/timeline";
import { mustFindEpisode } from "../episodes/must-find-episode";
import type { Problem } from "../problem";
import { runAbortable } from "../run-abortable";
import { sourceLanguage } from "../scripts/spoken-script";
import { mustFindStory } from "../stories/must-find-story";
import { mustEpisodeLanguage } from "../stories/story-languages";
import { linesOfFiles, type CutRecording } from "../voice/check-recording";
import { readRecording } from "../voice/recording-files";
import type { VoicePart } from "../voice/voice-parts";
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
}

const BUSY = "StoryPilot is already making a video. Wait, or stop it.";

/** Makes one video at a time, from the approved pictures and recordings of an episode. */
export const createVideoMaker = ({
  cut = cutRecording,
  db,
  folders,
  onChange,
  render = renderReel,
}: VideoMakerOptions): VideoMaker => {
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
    collectReel(db, episodeId, folders.pictures, language, folders.audio);

  const ofLanguage = (episodeId: EpisodeId, language?: Language) => {
    const source = sourceLanguage(db, episodeId);
    const wanted = language ?? source;
    mustEpisodeLanguage(db, episodeId, wanted);
    return { isSource: wanted === source, language: wanted };
  };

  /** A clip for each line of a part. A file that cannot be cut is marked, so it is recorded again. */
  const cutPart = async (
    episodeId: EpisodeId,
    { lines, recording, title }: VoicePart,
    signal: AbortSignal,
  ): Promise<Clip[]> => {
    if (!recording) {
      throw new Error(`${title} is not recorded`);
    }
    const texts = linesOfFiles(
      recording.files,
      lines.map(({ text }) => text),
    );
    const styles = linesOfFiles(
      recording.files,
      lines.map(({ style }) => style),
    );
    const clips: Clip[] = [];
    for (const [index, file] of recording.files.entries()) {
      const audio = await readRecording(folders.recordings, file.name);
      const cutClips = await cut(audio, texts[index] ?? [], signal);
      if (cutClips) {
        const fileStyles = styles[index] ?? [];
        clips.push(
          ...cutClips.map((clip, clipIndex) => ({
            ...clip,
            style: fileStyles[clipIndex] ?? clip.style,
          })),
        );
        continue;
      }
      if (file.lineCount === 1) {
        throw new Error(`${title} has a recording without any sound. Record it again.`);
      }
      const files = recording.files.map((other) =>
        other.name === file.name ? { ...other, isUnclear: true } : other,
      );
      saveRecordingFiles(db, episodeId, recording.id, files);
      throw new Error(`The lines of ${title} cannot be told apart. Record it again.`);
    }
    return clips;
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
    const shots = reel.shots.map(({ lines }) => spoken.splice(0, lines.length));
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
      { lineGapMs: reel.lineGapMs, pace: reel.pace },
    );
    const seconds = toSeconds(timeline.totalFrames);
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
