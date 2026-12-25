import { and, eq } from "drizzle-orm";
import type { Database } from "../database";
import type { PictureName } from "../pictures/picture-name";
import type { StoryId } from "../stories/story-id";
import { pictureQueue, storyPictures, type StoryPicture } from "./table";

const QUEUE_ROW = 1;

export interface QueueRow {
  isWarning: boolean;
  problem: string | null;
  storyId: StoryId | null;
}

export const listStoryPictures = (db: Database, storyId: StoryId): StoryPicture[] =>
  db.select().from(storyPictures).where(eq(storyPictures.storyId, storyId)).all();

/** Replaces the picture under this key. The new picture is not approved yet. */
export const saveStoryPicture = (
  db: Database,
  storyId: StoryId,
  key: string,
  picture: PictureName,
): void => {
  const row = { approvedAt: null, key, picture, storyId };
  db.insert(storyPictures)
    .values(row)
    .onConflictDoUpdate({ set: row, target: [storyPictures.storyId, storyPictures.key] })
    .run();
};

/** False when another picture is shown now than the one that was approved. */
export const approveStoryPicture = (
  db: Database,
  storyId: StoryId,
  key: string,
  picture: PictureName,
): boolean =>
  db
    .update(storyPictures)
    .set({ approvedAt: new Date() })
    .where(
      and(
        eq(storyPictures.storyId, storyId),
        eq(storyPictures.key, key),
        eq(storyPictures.picture, picture),
      ),
    )
    .returning()
    .all().length > 0;

export const readQueue = (db: Database): QueueRow | undefined =>
  db
    .select({
      isWarning: pictureQueue.isWarning,
      problem: pictureQueue.problem,
      storyId: pictureQueue.storyId,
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
  db.delete(pictureQueue).run();
};
