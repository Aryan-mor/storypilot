import { asc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { Database } from "../database";
import type { StoryId } from "../stories/story-id";
import { characterIdSchema, type CharacterId } from "./character-id";
import { characters, type Character } from "./table";

export type CharacterText = Pick<Character, "description" | "name" | "outfit">;

/** In the order they were added. */
export const listCharacters = (db: Database, storyId: StoryId): Character[] =>
  db
    .select()
    .from(characters)
    .where(eq(characters.storyId, storyId))
    .orderBy(asc(characters.createdAt), characters.id)
    .all();

export const findCharacter = (db: Database, id: CharacterId): Character | undefined =>
  db.select().from(characters).where(eq(characters.id, id)).get();

export const insertCharacter = (db: Database, storyId: StoryId, text: CharacterText): Character => {
  const character = {
    ...text,
    createdAt: new Date(),
    id: characterIdSchema.parse(randomUUID()),
    storyId,
  };
  db.insert(characters).values(character).run();
  return character;
};

export const updateCharacter = (db: Database, id: CharacterId, text: CharacterText): void => {
  db.update(characters).set(text).where(eq(characters.id, id)).run();
};

export const deleteCharacter = (db: Database, id: CharacterId): void => {
  db.delete(characters).where(eq(characters.id, id)).run();
};
