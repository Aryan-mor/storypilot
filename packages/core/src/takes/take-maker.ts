import { randomInt, randomUUID } from "node:crypto";
import path from "node:path";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import type { ShotId } from "@packages/db/scripts/script-id";
import { insertTake, listEpisodeTakes } from "@packages/db/takes/query";
import { takeIdSchema, type TakeId } from "@packages/db/takes/take-id";
import type { TakeProgress } from "@packages/local-video/engine";
import type { ConnectedEngine } from "@packages/local-video/engine-link";
import { newLogFile } from "@packages/local-video/log-files";
import {
  framesFor,
  MAX_TAKE_SECONDS,
  TAKE_HEIGHT,
  TAKE_WIDTH,
} from "@packages/local-video/take-format";
import { cutRecording, type Clip } from "@packages/render/clip";
import { SAMPLE_RATE } from "@packages/render/format";
import type { Crop } from "@packages/render/reel";
import { saveVoiceTrack, type PlacedClip } from "@packages/render/sound";
import { saveLastFrame, saveStill } from "@packages/render/still";
import { buildTimeline, toSeconds } from "@packages/render/timeline";
import { mustFindEpisode } from "../episodes/must-find-episode";
import type { Problem } from "../problem";
import { runAbortable } from "../run-abortable";
import type { CutRecording } from "../voice/check-recording";
import { createPartCutter, type PartCutter } from "../voice/cut-part";
import type { VoicePart } from "../voice/voice-parts";
import {
  findTakeFile,
  keepTakeFile,
  newTakeWorkFolder,
  removeTakeLeftovers,
  removeTakeWorkFolder,
} from "./take-files";
import { planTakes, type TakePlan, type VoicedLine } from "./take-plan";

const MAX_SEED = 2_147_483_647;
const BUSY = "StoryPilot is already making a shot video. Wait, or stop it.";
const NOT_CONNECTED = "Connect a WanGP folder under Connections first.";

export type TakeJob =
  | {
      episodeId: EpisodeId;
      language: Language | null;
      progress: TakeProgress;
      seed: number;
      shotId: ShotId;
      state: "making";
    }
  | {
      episodeId: EpisodeId;
      language: Language | null;
      problem: string;
      shotId: ShotId;
      state: "failed";
    }
  | { state: "idle" };

export interface TakeRequest {
  episodeId: EpisodeId;
  /** Null or omitted for shared shots. */
  language?: Language | null | undefined;
  /** Optional explicit seed. When omitted, a fresh seed unused by this shot version is chosen. */
  seed?: number | undefined;
  shotId: ShotId;
}

export interface TakeMaker {
  /** Path to the saved `.mp4` file for a take, if the engine folder is connected and the file exists. */
  find: (id: TakeId) => Promise<string | undefined>;
  make: (request: TakeRequest) => Problem | { ok: true; seed: number };
  removeLeftovers: () => Promise<void>;
  state: () => TakeJob;
  stop: () => void;
  takesFolder: () => string | undefined;
}

interface TakeMakerOptions {
  cut?: CutRecording;
  db: Database;
  engine: () => ConnectedEngine | undefined;
  folders: {
    logs: string;
    pictures: string;
    recordings: string;
  };
  onChange: (job: TakeJob) => void;
}

const clipSeconds = ({ samples }: Clip): number => samples.length / SAMPLE_RATE;

const cropOf = ({ cropX, cropY, cropZoom }: TakePlan["shot"]): Crop | undefined =>
  cropX === null && cropY === null && cropZoom === null
    ? undefined
    : {
        x: cropX ?? undefined,
        y: cropY ?? undefined,
        zoom: cropZoom ?? undefined,
      };

const pickSeed = (used: ReadonlySet<number>): number => {
  for (let tries = 0; tries < 20; tries += 1) {
    const candidate = randomInt(1, MAX_SEED);
    if (!used.has(candidate)) {
      return candidate;
    }
  }
  return randomInt(1, MAX_SEED);
};

const cutVoicedLines = async (
  cutPart: PartCutter,
  episodeId: EpisodeId,
  lines: readonly VoicedLine[],
  cache: Map<string, Clip[]>,
  signal: AbortSignal,
): Promise<Clip[]> => {
  const getPart = async (part: VoicePart): Promise<Clip[]> => {
    const key = part.recording?.id ?? part.key;
    const cached = cache.get(key);
    if (cached) {
      return cached;
    }
    const clips = await cutPart(episodeId, part, signal);
    cache.set(key, clips);
    return clips;
  };
  const result: Clip[] = [];
  for (const { index, part } of lines) {
    const partClips = await getPart(part);
    const clip = partClips[index];
    if (!clip) {
      throw new Error(`${part.title} is missing line ${String(index + 1)}`);
    }
    result.push(clip);
  }
  return result;
};

const measureWindow = (clips: readonly Clip[], timing: TakePlan["timing"]) => {
  const timeline = buildTimeline([clips.map(clipSeconds)], 0, 0, {
    lineGapMs: timing.lineGapMs,
    pace: timing.pace,
  });
  const window = timeline.shots[0];
  if (!window) {
    throw new Error("Could not time the lines of this shot");
  }
  return window;
};

const checkLength = (seconds: number): number => {
  if (seconds > MAX_TAKE_SECONDS) {
    throw new Error(
      `This shot is ${seconds.toFixed(1)} seconds long. Local video supports at most ${MAX_TAKE_SECONDS.toFixed(1)} seconds. Split the shot or use its picture.`,
    );
  }
  return framesFor(seconds);
};

/** Makes one shot video at a time using the connected local video engine. */
export const createTakeMaker = ({
  cut = cutRecording,
  db,
  engine,
  folders,
  onChange,
}: TakeMakerOptions): TakeMaker => {
  const cutPart = createPartCutter({ cut, db, folder: folders.recordings });
  let job: TakeJob = { state: "idle" };
  let cancel: (() => void) | undefined;

  const show = (next: TakeJob): void => {
    job = next;
    onChange(next);
  };

  const end = (next: TakeJob): void => {
    cancel = undefined;
    show(next);
  };

  const resolvePlan = ({ episodeId, language, shotId }: TakeRequest) => {
    mustFindEpisode(db, episodeId);
    const shotPlan = planTakes(db, episodeId).find(({ shot }) => shot.id === shotId);
    if (!shotPlan) {
      throw new Error("This shot is not in the current script");
    }
    if (shotPlan.kind === "picture") {
      throw new Error("This shot is set to use its picture");
    }
    if (shotPlan.kind === "unclear") {
      throw new Error("Choose who speaks on camera in this shot first");
    }
    const wantedLanguage = language ?? null;
    const version = shotPlan.versions.find((candidate) => candidate.language === wantedLanguage);
    if (!version) {
      throw new Error(
        wantedLanguage === null
          ? "This shot is on camera and needs a language"
          : `This shot has no video version for ${wantedLanguage}`,
      );
    }
    if (version.waitingFor !== null || !version.plan) {
      throw new Error(version.waitingFor ?? "This shot video is not ready to be made yet");
    }
    return { language: version.language, plan: version.plan };
  };

  const prepareMedia = async (
    takesFolder: string,
    episodeId: EpisodeId,
    plan: TakePlan,
    workDir: string,
    signal: AbortSignal,
  ): Promise<{ audio?: string | undefined; frames: number; picture: string }> => {
    const picture = path.join(workDir, "start.png");
    if (plan.chainsFrom) {
      const previousFile = await findTakeFile(takesFolder, plan.chainsFrom.takeId);
      if (!previousFile) {
        throw new Error(
          `The approved video of ${plan.chainsFrom.title} is missing. Make it again first.`,
        );
      }
      await saveLastFrame(
        previousFile,
        plan.chainsFrom.frames,
        picture,
        { height: TAKE_HEIGHT, width: TAKE_WIDTH },
        signal,
      );
    } else {
      await saveStill(
        {
          crop: cropOf(plan.shot),
          framing: plan.shot.framing,
          height: TAKE_HEIGHT,
          picture: path.join(folders.pictures, plan.picture),
          width: TAKE_WIDTH,
        },
        picture,
        signal,
      );
    }
    const cache = new Map<string, Clip[]>();
    if (plan.guide) {
      const clips = await cutVoicedLines(cutPart, episodeId, plan.guide.lines, cache, signal);
      const window = measureWindow(clips, plan.timing);
      const seconds = toSeconds(window.frames);
      const frames = checkLength(seconds);
      const ownSet = new Set(plan.guide.ownLines);
      const placed: PlacedClip[] = clips.flatMap((clip, index) =>
        ownSet.has(index) ? [{ clip, start: window.lineStarts[index] ?? 0 }] : [],
      );
      const audio = path.join(workDir, "guide.wav");
      await saveVoiceTrack(placed, seconds, audio, signal);
      return { audio, frames, picture };
    }
    let longest = 0;
    for (const lines of plan.voices) {
      const clips = await cutVoicedLines(cutPart, episodeId, lines, cache, signal);
      longest = Math.max(longest, toSeconds(measureWindow(clips, plan.timing).frames));
    }
    return { frames: checkLength(longest), picture };
  };

  const runTake = async (
    connected: ConnectedEngine,
    episodeId: EpisodeId,
    language: Language | null,
    shotId: ShotId,
    plan: TakePlan,
    seed: number,
    signal: AbortSignal,
  ): Promise<void> => {
    const workDir = await newTakeWorkFolder(connected.takesFolder);
    try {
      const media = await prepareMedia(connected.takesFolder, episodeId, plan, workDir, signal);
      const log = await newLogFile(folders.logs);
      const result = await connected.engine.make(
        {
          ...(media.audio ? { audio: media.audio } : {}),
          ...(plan.imagePromptMode === "SE" ? { endPicture: media.picture } : {}),
          frames: media.frames,
          picture: media.picture,
          prompt: plan.prompt,
          seed,
        },
        {
          folder: workDir,
          log,
          onProgress: (progress) => {
            if (!signal.aborted) {
              show({ episodeId, language, progress, seed, shotId, state: "making" });
            }
          },
          signal,
        },
      );
      signal.throwIfAborted();
      mustFindEpisode(db, episodeId);
      const id = takeIdSchema.parse(randomUUID());
      await keepTakeFile(connected.takesFolder, id, result.file);
      insertTake(db, {
        createdAt: new Date(),
        episodeId,
        frames: result.frames,
        id,
        key: plan.key,
        prompt: plan.prompt,
        seed,
      });
    } finally {
      await removeTakeWorkFolder(workDir);
    }
  };

  return {
    find: async (id) => {
      const folder = engine()?.takesFolder;
      return folder ? findTakeFile(folder, id) : undefined;
    },
    make: (request) => {
      if (cancel) {
        return { ok: false, problem: BUSY };
      }
      const connected = engine();
      if (!connected) {
        return { ok: false, problem: NOT_CONNECTED };
      }
      let resolved: ReturnType<typeof resolvePlan>;
      try {
        resolved = resolvePlan(request);
      } catch (error) {
        return { ok: false, problem: error instanceof Error ? error.message : String(error) };
      }
      const usedSeeds = new Set(
        listEpisodeTakes(db, request.episodeId)
          .filter((take) => take.key === resolved.plan.key)
          .map((take) => take.seed),
      );
      const seed = request.seed ?? pickSeed(usedSeeds);
      show({
        episodeId: request.episodeId,
        language: resolved.language,
        progress: { reason: "Preparing picture and sound", step: "waiting" },
        seed,
        shotId: request.shotId,
        state: "making",
      });
      cancel = runAbortable(
        (signal) =>
          runTake(
            connected,
            request.episodeId,
            resolved.language,
            request.shotId,
            resolved.plan,
            seed,
            signal,
          ),
        () => {
          end({ state: "idle" });
        },
        (problem) => {
          end({
            episodeId: request.episodeId,
            language: resolved.language,
            problem,
            shotId: request.shotId,
            state: "failed",
          });
        },
      );
      return { ok: true, seed };
    },
    removeLeftovers: async () => {
      const folder = engine()?.takesFolder;
      if (folder) {
        await removeTakeLeftovers(folder);
      }
    },
    state: () => job,
    stop: () => {
      if (cancel) {
        cancel();
        end({ state: "idle" });
      }
    },
    takesFolder: () => engine()?.takesFolder,
  };
};
