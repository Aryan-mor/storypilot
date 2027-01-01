import { asc, eq, getColumns, inArray, sql } from "drizzle-orm";
import type { Database } from "../database";
import type { EpisodeId } from "../episodes/episode-id";
import type { FlowSceneId, FlowTakeId } from "./flow-ids";
import { flowScenes, flowTakes, type FlowScene, type FlowTake } from "./table";

export type FlowTakeChange = Partial<
  Pick<FlowTake, "appId" | "isSent" | "problem" | "requestId" | "state">
>;

const ACTIVE = ["queued", "sending"] as const;

export const listFlowScenes = (db: Database, episodeId: EpisodeId): FlowScene[] =>
  db
    .select()
    .from(flowScenes)
    .where(eq(flowScenes.episodeId, episodeId))
    .orderBy(asc(flowScenes.position))
    .all();

export const findFlowScene = (db: Database, id: FlowSceneId): FlowScene | undefined =>
  db.select().from(flowScenes).where(eq(flowScenes.id, id)).get();

/** Keeps the scenes with these ids and their takes, and deletes the others of the episode. */
export const replaceFlowScenes = (
  db: Database,
  episodeId: EpisodeId,
  scenes: readonly FlowScene[],
): void => {
  db.transaction((tx) => {
    const kept = new Set(scenes.map(({ id }) => id));
    const gone = tx
      .select({ id: flowScenes.id })
      .from(flowScenes)
      .where(eq(flowScenes.episodeId, episodeId))
      .all()
      .filter(({ id }) => !kept.has(id));
    for (const { id } of gone) {
      tx.delete(flowScenes).where(eq(flowScenes.id, id)).run();
    }
    for (const scene of scenes) {
      tx.insert(flowScenes)
        .values(scene)
        .onConflictDoUpdate({ set: scene, target: flowScenes.id })
        .run();
    }
  });
};

export const chooseFlowTake = (db: Database, sceneId: FlowSceneId, takeId: FlowTakeId): void => {
  db.update(flowScenes).set({ takeId }).where(eq(flowScenes.id, sceneId)).run();
};

export const findFlowTake = (db: Database, id: FlowTakeId): FlowTake | undefined =>
  db.select().from(flowTakes).where(eq(flowTakes.id, id)).get();

/** The takes of the scenes of an episode, the oldest first. */
export const listFlowTakes = (db: Database, episodeId: EpisodeId): FlowTake[] =>
  db
    .select(getColumns(flowTakes))
    .from(flowTakes)
    .innerJoin(flowScenes, eq(flowTakes.sceneId, flowScenes.id))
    .where(eq(flowScenes.episodeId, episodeId))
    .orderBy(asc(flowTakes.createdAt), sql`${flowTakes}.rowid`)
    .all();

/** What the queue still has to do, of all episodes, in the order in which it was asked for. */
export const listActiveFlowTakes = (db: Database): FlowTake[] =>
  db
    .select()
    .from(flowTakes)
    .where(inArray(flowTakes.state, [...ACTIVE]))
    .orderBy(asc(flowTakes.createdAt), sql`rowid`)
    .all();

export const insertFlowTake = (db: Database, take: FlowTake): void => {
  db.insert(flowTakes).values(take).run();
};

export const updateFlowTake = (db: Database, id: FlowTakeId, change: FlowTakeChange): void => {
  db.update(flowTakes).set(change).where(eq(flowTakes.id, id)).run();
};

export const deleteFlowTake = (db: Database, id: FlowTakeId): void => {
  db.delete(flowTakes).where(eq(flowTakes.id, id)).run();
};
