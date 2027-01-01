import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { FlowTakeId } from "@packages/db/flow-scenes/flow-ids";
import { findFlowTake, listFlowScenes } from "@packages/db/flow-scenes/query";
import type { PictureName } from "@packages/db/pictures/picture-name";
import type { ShotId } from "@packages/db/scripts/script-id";
import { flowClipPath } from "./clip-files";
import { coverageProblems } from "./coverage";

/** The clip of a scene, which takes the place of the shots that it covers. */
export interface ReelClip {
  file: string;
  /** Places of its shots in the script. */
  firstShot: number;
  shotCount: number;
  startFrame: PictureName;
  takeId: FlowTakeId;
  trimEndSeconds: number | undefined;
  trimStartSeconds: number;
}

export interface ReelClips {
  clips: ReelClip[];
  /** Why a clip cannot be placed. */
  problems: string[];
}

/** The clips that the video of an episode uses, for the shots of its script in order. */
export const listReelClips = (
  db: Database,
  episodeId: EpisodeId,
  shotIds: readonly ShotId[],
  folder: string,
): ReelClips => {
  const scenes = listFlowScenes(db, episodeId);
  const coverage = coverageProblems(shotIds, scenes);
  const result: ReelClips = { clips: [], problems: [] };
  for (const [index, scene] of scenes.entries()) {
    const take = scene.takeId ? findFlowTake(db, scene.takeId) : undefined;
    if (!take) {
      continue;
    }
    const problem = coverage[index];
    if (problem) {
      result.problems.push(`Flow scene ${String(index + 1)}: ${problem}`);
      continue;
    }
    const [first] = scene.shotIds;
    result.clips.push({
      file: flowClipPath(folder, take.id),
      firstShot: first ? shotIds.indexOf(first) : 0,
      shotCount: scene.shotIds.length,
      startFrame: scene.startFrame,
      takeId: take.id,
      trimEndSeconds: scene.trimEndMs === null ? undefined : scene.trimEndMs / 1000,
      trimStartSeconds: scene.trimStartMs / 1000,
    });
  }
  return result;
};
