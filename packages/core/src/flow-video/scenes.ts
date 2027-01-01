import { createHash, randomUUID } from "node:crypto";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { FlowSceneId, FlowTakeId } from "@packages/db/flow-scenes/flow-ids";
import { flowSceneIdSchema } from "@packages/db/flow-scenes/flow-ids";
import { listFlowScenes, listFlowTakes, replaceFlowScenes } from "@packages/db/flow-scenes/query";
import type { FlowScene, FlowTake } from "@packages/db/flow-scenes/table";
import type { PictureName } from "@packages/db/pictures/picture-name";
import { findScript } from "@packages/db/scripts/query";
import type { ShotId } from "@packages/db/scripts/script-id";
import type { PictureFile } from "@packages/pictures/picture-file";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { readPicture, savePicture } from "../pictures/picture-files";
import { listDrawable } from "../storyboard/storyboard";
import { coverageProblems } from "./coverage";

export const MAX_FLOW_SCENES = 40;
export const MAX_FLOW_PROMPT = 4000;
/** What Flow makes. A clip that the user attaches can be longer. */
export const FLOW_CLIP_SECONDS = 8;

export type FlowSceneStatus = "done" | "failed" | "making" | "none" | "queued" | "starting";

export interface FlowSceneView {
  /** The take whose clip is used in the video. */
  clipId: FlowTakeId | null;
  /** Why it cannot stand for its shots in the episode's video. */
  coverageProblem: string | null;
  endFrame: PictureName | null;
  id: FlowSceneId;
  /** Its clip was made from another prompt or other frames. */
  isStale: boolean;
  /** Flow may have got the last request, so it may have cost credits. */
  maybeSent: boolean;
  number: number;
  problem: string | null;
  prompt: string;
  seconds: number;
  shotIds: readonly ShotId[];
  source: FlowTake["source"] | null;
  startFrame: PictureName;
  status: FlowSceneStatus;
  trimEndSeconds: number | null;
  trimStartSeconds: number;
}

/** What is given for one scene. What is left out of a scene that exists stays. */
export interface FlowSceneInput {
  endFrame?: PictureFile | null | undefined;
  id?: FlowSceneId | undefined;
  prompt?: string | undefined;
  seconds?: number | undefined;
  shotIds?: readonly ShotId[] | undefined;
  startFrame?: PictureFile | undefined;
  trimEndSeconds?: number | null | undefined;
  trimStartSeconds?: number | undefined;
}

export const isActiveTake = ({ state }: Pick<FlowTake, "state">): boolean =>
  state === "queued" || state === "sending";

/** True when a take was made from what the scene says now. */
export const isOfScene = (take: FlowTake, scene: FlowScene): boolean =>
  take.prompt === scene.prompt &&
  take.startFrame === scene.startFrame &&
  take.endFrame === scene.endFrame;

const statusOf = (latest: FlowTake | undefined, hasClip: boolean): FlowSceneStatus => {
  if (latest?.state === "queued") {
    return "queued";
  }
  if (latest?.state === "sending") {
    return latest.isSent ? "making" : "starting";
  }
  if (latest?.state === "failed") {
    return "failed";
  }
  return hasClip ? "done" : "none";
};

export const scriptShotIds = (db: Database, episodeId: EpisodeId): ShotId[] =>
  findScript(db, episodeId)?.scenes.flatMap(({ shots }) => shots.map(({ id }) => id)) ?? [];

export const readFlowScenes = (db: Database, episodeId: EpisodeId): FlowSceneView[] => {
  const scenes = listFlowScenes(db, episodeId);
  const takes = listFlowTakes(db, episodeId);
  const problems = coverageProblems(scriptShotIds(db, episodeId), scenes);
  return scenes.map((scene, index) => {
    const own = takes.filter(({ sceneId }) => sceneId === scene.id);
    const latest = own.at(-1);
    const clip = own.find(({ id }) => id === scene.takeId);
    return {
      clipId: clip?.id ?? null,
      coverageProblem: problems[index] ?? null,
      endFrame: scene.endFrame,
      id: scene.id,
      isStale: clip?.source === "flow" && !isOfScene(clip, scene),
      maybeSent: latest?.state === "failed" && latest.isSent,
      number: index + 1,
      problem: latest?.problem ?? null,
      prompt: scene.prompt,
      seconds: scene.seconds,
      shotIds: scene.shotIds,
      source: clip?.source ?? null,
      startFrame: scene.startFrame,
      status: statusOf(latest, clip !== undefined),
      trimEndSeconds: scene.trimEndMs === null ? null : scene.trimEndMs / 1000,
      trimStartSeconds: scene.trimStartMs / 1000,
    };
  });
};

/** The same bytes keep the same name, so giving a frame again changes nothing. */
const keepFrame = (folder: string, file: PictureFile): Promise<PictureName> => {
  const hex = createHash("sha256").update(file.bytes).digest("hex");
  const id = [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20)];
  return savePicture(folder, [...id, hex.slice(20, 32)].join("-"), file);
};

/** The approved picture of the first shot of a new scene. */
const shotPicture = async (
  db: Database,
  folder: string,
  episodeId: EpisodeId,
  shotId: ShotId | undefined,
): Promise<PictureFile> => {
  const item = listDrawable(db, episodeId).find(({ id }) => id === shotId);
  if (!item?.isReady || !item.picture) {
    throw new Error("Give a start frame, or approve the picture of the first shot of the scene");
  }
  return readPicture(folder, item.picture);
};

const toMs = (seconds: number): number => Math.round(seconds * 1000);

interface SceneTools {
  db: Database;
  episodeId: EpisodeId;
  folder: string;
}

/** Null takes it away, and what is left out stays. */
const endFrameOf = async (
  folder: string,
  given: PictureFile | null | undefined,
  known: FlowScene | undefined,
): Promise<PictureName | null> => {
  if (given === undefined) {
    return known?.endFrame ?? null;
  }
  return given === null ? null : keepFrame(folder, given);
};

const trimOf = (
  { trimEndSeconds, trimStartSeconds }: FlowSceneInput,
  known: FlowScene | undefined,
): Pick<FlowScene, "trimEndMs" | "trimStartMs"> => {
  const trimStartMs =
    trimStartSeconds === undefined ? (known?.trimStartMs ?? 0) : toMs(trimStartSeconds);
  if (trimEndSeconds === undefined) {
    return { trimEndMs: known?.trimEndMs ?? null, trimStartMs };
  }
  return { trimEndMs: trimEndSeconds === null ? null : toMs(trimEndSeconds), trimStartMs };
};

const toRow = async (
  { db, episodeId, folder }: SceneTools,
  input: FlowSceneInput,
  known: FlowScene | undefined,
  position: number,
): Promise<FlowScene> => {
  const prompt = input.prompt?.trim() ?? known?.prompt;
  const shotIds = input.shotIds ? [...input.shotIds] : known?.shotIds;
  if (!prompt || !shotIds || shotIds.length === 0) {
    throw new Error(`Give a prompt and the shots of scene ${String(position + 1)}`);
  }
  const startFile =
    input.startFrame ?? (known ? undefined : await shotPicture(db, folder, episodeId, shotIds[0]));
  const startFrame = startFile ? await keepFrame(folder, startFile) : known?.startFrame;
  if (!startFrame) {
    throw new Error(`Give a start frame for scene ${String(position + 1)}`);
  }
  const endFrame = await endFrameOf(folder, input.endFrame, known);
  const { trimEndMs, trimStartMs } = trimOf(input, known);
  if (trimEndMs !== null && trimEndMs - trimStartMs < 500) {
    throw new Error(`Scene ${String(position + 1)} is trimmed to less than half a second`);
  }
  return {
    endFrame,
    episodeId,
    id: known?.id ?? flowSceneIdSchema.parse(randomUUID()),
    position,
    prompt,
    seconds: input.seconds ?? known?.seconds ?? FLOW_CLIP_SECONDS,
    shotIds,
    startFrame,
    takeId: known?.takeId ?? null,
    trimEndMs,
    trimStartMs,
  };
};

const mustBeRemovable = (db: Database, episodeId: EpisodeId, kept: ReadonlySet<FlowSceneId>) => {
  const busy = listFlowTakes(db, episodeId).some(
    (take) => !kept.has(take.sceneId) && isActiveTake(take),
  );
  if (busy) {
    throw new Error("A scene that you left out is being made. Stop it first");
  }
};

/**
 * Saves the scenes of an episode in this order. A scene that is given with its id keeps its clip,
 * and one that is left out is removed.
 */
export const saveFlowScenes = async (
  db: Database,
  folder: string,
  episodeId: EpisodeId,
  inputs: readonly FlowSceneInput[],
): Promise<FlowSceneView[]> => {
  mustFindEpisode(db, episodeId);
  if (inputs.length > MAX_FLOW_SCENES) {
    throw new Error(`An episode has at most ${String(MAX_FLOW_SCENES)} scenes`);
  }
  const saved = new Map(listFlowScenes(db, episodeId).map((scene) => [scene.id, scene]));
  const rows: FlowScene[] = [];
  for (const [position, input] of inputs.entries()) {
    const known = input.id === undefined ? undefined : saved.get(input.id);
    if (input.id !== undefined && (!known || rows.some(({ id }) => id === input.id))) {
      throw new Error("Give each id of a scene of this episode once. A new scene has none");
    }
    rows.push(await toRow({ db, episodeId, folder }, input, known, position));
  }
  const problems = coverageProblems(scriptShotIds(db, episodeId), rows);
  const wrong = problems.findIndex((problem) => problem !== null);
  if (wrong >= 0) {
    throw new Error(`Scene ${String(wrong + 1)}: ${problems[wrong] ?? ""}`);
  }
  // Read again after the files were saved, in case a scene started meanwhile.
  mustBeRemovable(db, episodeId, new Set(rows.map(({ id }) => id)));
  const latest = new Map(listFlowScenes(db, episodeId).map((scene) => [scene.id, scene.takeId]));
  const withClips = rows.map((row) => ({ ...row, takeId: latest.get(row.id) ?? row.takeId }));
  replaceFlowScenes(db, episodeId, withClips);
  return readFlowScenes(db, episodeId);
};
