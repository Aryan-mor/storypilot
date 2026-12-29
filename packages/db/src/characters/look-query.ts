import { and, asc, eq, isNull, or, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { Database } from "../database";
import type { PictureName } from "../pictures/picture-name";
import type { StoryId } from "../stories/story-id";
import { stories, storyLooks, type Story } from "../stories/table";
import { lookIdSchema, type CharacterId, type LookId } from "./character-id";
import { looks, type Look } from "./table";

/** Scripts number the looks, so two of the same millisecond must not change places. */
const AS_ADDED = [asc(looks.createdAt), sql`${looks}.rowid`];

export type LookText = Pick<Look, "name" | "outfit">;

/** In the order they were added. */
export const listLooks = (db: Database, characterId: CharacterId): Look[] =>
  db
    .select()
    .from(looks)
    .where(eq(looks.characterId, characterId))
    .orderBy(...AS_ADDED)
    .all();

/** The looks of a character that a story can use, in the order they were added. */
export const listStoryLooks = (db: Database, characterId: CharacterId, storyId: StoryId): Look[] =>
  db
    .select({ look: looks })
    .from(looks)
    .leftJoin(storyLooks, eq(storyLooks.lookId, looks.id))
    .where(
      and(
        eq(looks.characterId, characterId),
        or(isNull(storyLooks.storyId), eq(storyLooks.storyId, storyId)),
      ),
    )
    .orderBy(...AS_ADDED)
    .all()
    .map(({ look }) => look);

/** The only story that can use the look. Undefined when all stories can. */
export const findStoryOfLook = (db: Database, id: LookId): Story | undefined =>
  db
    .select({ story: stories })
    .from(storyLooks)
    .innerJoin(stories, eq(stories.id, storyLooks.storyId))
    .where(eq(storyLooks.lookId, id))
    .get()?.story;

export const findLook = (db: Database, id: LookId): Look | undefined =>
  db.select().from(looks).where(eq(looks.id, id)).get();

export const newLook = (characterId: CharacterId, text: LookText): Look => ({
  ...text,
  approvedAt: null,
  characterId,
  createdAt: new Date(),
  drawnFrom: null,
  id: lookIdSchema.parse(randomUUID()),
  picture: null,
  referencePicture: null,
});

export const insertLook = (db: Database, characterId: CharacterId, text: LookText): Look => {
  const look = newLook(characterId, text);
  db.insert(looks).values(look).run();
  return look;
};

/** From now on only this story can use the look. */
export const keepLookInStory = (db: Database, lookId: LookId, storyId: StoryId): void => {
  db.insert(storyLooks).values({ lookId, storyId }).run();
};

/** From now on all stories can use the look. */
export const shareLook = (db: Database, id: LookId): void => {
  db.delete(storyLooks).where(eq(storyLooks.lookId, id)).run();
};

export const updateLook = (db: Database, id: LookId, text: LookText): void => {
  db.update(looks).set(text).where(eq(looks.id, id)).run();
};

export const setLookReference = (db: Database, id: LookId, picture: PictureName | null): void => {
  db.update(looks).set({ referencePicture: picture }).where(eq(looks.id, id)).run();
};

export const deleteLook = (db: Database, id: LookId): void => {
  db.delete(looks).where(eq(looks.id, id)).run();
};

export const withdrawLook = (db: Database, id: LookId): void => {
  db.update(looks).set({ approvedAt: null }).where(eq(looks.id, id)).run();
};

/** Replaces the outfit sheet. The new picture is not approved yet. */
export const saveOutfit = (
  db: Database,
  id: LookId,
  sheet: { drawnFrom: PictureName; picture: PictureName },
): void => {
  db.update(looks)
    .set({ ...sheet, approvedAt: null })
    .where(eq(looks.id, id))
    .run();
};

/** False when the sheet now shows another picture than the one that was approved. */
export const approveOutfit = (db: Database, id: LookId, picture: PictureName): boolean =>
  db
    .update(looks)
    .set({ approvedAt: new Date() })
    .where(and(eq(looks.id, id), eq(looks.picture, picture)))
    .returning()
    .all().length > 0;
