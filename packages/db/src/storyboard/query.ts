import { and, eq } from "drizzle-orm";
import type { Database } from "../database";
import type { EpisodeId } from "../episodes/episode-id";
import type { PictureName } from "../pictures/picture-name";
import { episodePictures, pictureQueue, type EpisodePicture } from "./table";

const QUEUE_ROW = 1;
/** Holds Flow's warning, which outlasts what the queue draws with other services. */
const WARNING_ROW = 2;

export interface QueueRow {
  episodeId: EpisodeId | null;
  isWarning: boolean;
  problem: string | null;
}

export const listEpisodePictures = (db: Database, episodeId: EpisodeId): EpisodePicture[] =>
  db.select().from(episodePictures).where(eq(episodePictures.episodeId, episodeId)).all();

/** Replaces the picture under this key. The new picture is not approved yet. */
export const saveEpisodePicture = (
  db: Database,
  episodeId: EpisodeId,
  key: string,
  picture: PictureName,
): void => {
  const row = { approvedAt: null, key, picture, episodeId };
  db.insert(episodePictures)
    .values(row)
    .onConflictDoUpdate({ set: row, target: [episodePictures.episodeId, episodePictures.key] })
    .run();
};

/** False when another picture is shown now than the one that was approved. */
export const approveEpisodePicture = (
  db: Database,
  episodeId: EpisodeId,
  key: string,
  picture: PictureName,
): boolean =>
  db
    .update(episodePictures)
    .set({ approvedAt: new Date() })
    .where(
      and(
        eq(episodePictures.episodeId, episodeId),
        eq(episodePictures.key, key),
        eq(episodePictures.picture, picture),
      ),
    )
    .returning()
    .all().length > 0;

export const readQueue = (db: Database): QueueRow | undefined =>
  db
    .select({
      isWarning: pictureQueue.isWarning,
      problem: pictureQueue.problem,
      episodeId: pictureQueue.episodeId,
    })
    .from(pictureQueue)
    .where(eq(pictureQueue.id, QUEUE_ROW))
    .get();

export const writeQueue = (db: Database, row: QueueRow): void => {
  db.insert(pictureQueue)
    .values({ ...row, id: QUEUE_ROW })
    .onConflictDoUpdate({ set: row, target: pictureQueue.id })
    .run();
};

export const clearQueue = (db: Database): void => {
  db.delete(pictureQueue).where(eq(pictureQueue.id, QUEUE_ROW)).run();
};

export const readFlowWarning = (db: Database): string | undefined =>
  db
    .select({ problem: pictureQueue.problem })
    .from(pictureQueue)
    .where(eq(pictureQueue.id, WARNING_ROW))
    .get()?.problem ?? undefined;

export const saveFlowWarning = (db: Database, problem: string): void => {
  const row = { episodeId: null, isWarning: true, problem };
  db.insert(pictureQueue)
    .values({ ...row, id: WARNING_ROW })
    .onConflictDoUpdate({ set: row, target: pictureQueue.id })
    .run();
};

export const clearFlowWarning = (db: Database): void => {
  db.delete(pictureQueue).where(eq(pictureQueue.id, WARNING_ROW)).run();
};
