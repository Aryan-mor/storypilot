import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import {
  findEpisodeOfShot,
  findScript,
  type SavedScene,
  type SavedShot,
} from "@packages/db/scripts/query";
import type { ShotId } from "@packages/db/scripts/script-id";
import { SHOT_GONE } from "../problem";

export interface FoundShot {
  episodeId: EpisodeId;
  scene: SavedScene;
  shot: SavedShot;
}

export const mustFindShot = (db: Database, shotId: ShotId): FoundShot => {
  const episodeId = findEpisodeOfShot(db, shotId);
  const scenes = episodeId ? (findScript(db, episodeId)?.scenes ?? []) : [];
  for (const scene of scenes) {
    const shot = scene.shots.find(({ id }) => id === shotId);
    if (shot && episodeId) {
      return { episodeId, scene, shot };
    }
  }
  throw new Error(SHOT_GONE);
};
