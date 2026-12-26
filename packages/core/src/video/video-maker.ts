import path from "node:path";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { saveRecordingFiles } from "@packages/db/recordings/query";
import { cutRecording, type Clip } from "@packages/render/clip";
import { renderReel } from "@packages/render/render-reel";
import { mustFindEpisode } from "../episodes/must-find-episode";
import type { Problem } from "../problem";
import { runAbortable } from "../run-abortable";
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
  | { done: number; episodeId: EpisodeId; state: "making"; total: number }
  | { episodeId: EpisodeId; problem: string; state: "failed" }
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
  find: (episodeId: EpisodeId) => Promise<VideoFile | undefined>;
  make: (episodeId: EpisodeId) => Problem | { ok: true };
  read: (episodeId: EpisodeId) => Promise<VideoState>;
  removeLeftovers: () => Promise<void>;
  stop: () => void;
}

interface VideoMakerOptions {
  cut?: CutRecording;
  db: Database;
  folders: { fonts: string; pictures: string; recordings: string; videos: string };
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

  const collect = (episodeId: EpisodeId) => collectReel(db, episodeId, folders.pictures);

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
    const clips: Clip[] = [];
    for (const [index, file] of recording.files.entries()) {
      const audio = await readRecording(folders.recordings, file.name);
      const cutClips = await cut(audio, texts[index] ?? [], signal);
      if (cutClips) {
        clips.push(...cutClips);
        continue;
      }
      if (file.lineCount === 1) {
        throw new Error(`${title} has a recording without any sound. Record it again.`);
      }
      const files = recording.files.map((other) =>
        other.name === file.name ? { ...other, isUnclear: true } : other,
      );
      saveRecordingFiles(db, episodeId, recording.id, files);
      throw new Error(`The lines of ${title} cannot be told apart. Record it line by line.`);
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
      throw new Error("The vote card has no narration");
    }
    // A part can begin or end inside a shot, so each shot takes as many clips as it has lines.
    const shots = reel.shots.map(({ lines }) => spoken.splice(0, lines.length));
    return { card, shots };
  };

  const makeVideo = async (
    episodeId: EpisodeId,
    ready: ReadyReel,
    signal: AbortSignal,
  ): Promise<void> => {
    const workDir = await newWorkFolder(folders.videos);
    try {
      const voice = await collectVoice(episodeId, ready, signal);
      const output = path.join(workDir, "video.mp4");
      await render(
        ready.reel,
        voice,
        { fontsDir: folders.fonts, output, workDir },
        {
          onPiece: (done, total) => {
            if (!signal.aborted) {
              show({ done, episodeId, state: "making", total });
            }
          },
          signal,
        },
      );
      signal.throwIfAborted();
      // The episode can be deleted while its video is made.
      mustFindEpisode(db, episodeId);
      await keepVideo(folders.videos, episodeId, ready.key, output);
    } finally {
      await removeWorkFolder(workDir);
    }
  };

  return {
    find: (episodeId) => findVideo(folders.videos, episodeId, collect(episodeId).ready?.key),
    make: (episodeId) => {
      if (cancel) {
        return { ok: false, problem: BUSY };
      }
      const { missing, ready } = collect(episodeId);
      if (!ready) {
        return { ok: false, problem: missing.join(". ") };
      }
      // The vote card is a picture too.
      show({ done: 0, episodeId, state: "making", total: ready.reel.shots.length + 1 });
      cancel = runAbortable(
        (signal) => makeVideo(episodeId, ready, signal),
        () => {
          end({ state: "idle" });
        },
        (problem) => {
          end({ episodeId, problem, state: "failed" });
        },
      );
      return { ok: true };
    },
    read: async (episodeId) => {
      const { missing, ready } = collect(episodeId);
      const file = await findVideo(folders.videos, episodeId, ready?.key);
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
