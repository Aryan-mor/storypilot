import { asc, eq, inArray } from "drizzle-orm";
import type { CharacterId } from "../characters/character-id";
import type { Database } from "../database";
import type { EpisodeId } from "../episodes/episode-id";
import type { SceneId } from "./script-id";
import type { Side } from "./style-enums";
import { scenePositions, scripts, scriptScenes } from "./table";

/** Where somebody is in a scene, as seen by the viewer. */
export interface ScenePosition {
  characterId: CharacterId;
  side: Side;
  spot: string;
}

/** Saves the positions of a scene that has none yet, from the viewer's left to right. */
export const insertScenePositions = (
  db: Pick<Database, "insert">,
  sceneId: SceneId,
  positions: readonly ScenePosition[],
): void => {
  for (const [position, { characterId, side, spot }] of positions.entries()) {
    db.insert(scenePositions).values({ characterId, position, sceneId, side, spot }).run();
  }
};

/** Reads the positions of these scenes, each from the viewer's left to right. */
export const listScenePositions = (
  db: Database,
  sceneIds: SceneId[],
): ((sceneId: SceneId) => ScenePosition[]) => {
  const rows = db
    .select()
    .from(scenePositions)
    .where(inArray(scenePositions.sceneId, sceneIds))
    .orderBy(asc(scenePositions.position))
    .all();
  return (sceneId) =>
    rows
      .filter((row) => row.sceneId === sceneId)
      .map(({ characterId, side, spot }) => ({ characterId, side, spot }));
};

/** The episode whose newest script has this scene. */
export const findEpisodeOfScene = (db: Database, sceneId: SceneId): EpisodeId | undefined =>
  db
    .select({ episodeId: scripts.episodeId })
    .from(scriptScenes)
    .innerJoin(scripts, eq(scripts.id, scriptScenes.scriptId))
    .where(eq(scriptScenes.id, sceneId))
    .get()?.episodeId;

/** Replaces the positions of a scene. Returns false when the scene does not exist. */
export const setScenePositions = (
  db: Database,
  sceneId: SceneId,
  positions: readonly ScenePosition[],
): boolean =>
  db.transaction((tx) => {
    const scene = tx.select().from(scriptScenes).where(eq(scriptScenes.id, sceneId)).get();
    if (!scene) {
      return false;
    }
    tx.delete(scenePositions).where(eq(scenePositions.sceneId, sceneId)).run();
    insertScenePositions(tx, sceneId, positions);
    return true;
  });
