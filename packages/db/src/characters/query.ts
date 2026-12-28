import { and, asc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { Database } from "../database";
import type { EpisodeId } from "../episodes/episode-id";
import { episodeCharacters } from "../episodes/table";
import type { PictureName } from "../pictures/picture-name";
import type { ProjectId } from "../projects/project-id";
import { projectCharacters } from "../projects/table";
import { DEFAULT_WORLD, type Kind, type WorldId } from "../worlds/worlds";
import { characterIdSchema, type CharacterId } from "./character-id";
import { characters, looks, type Character } from "./table";

export type CharacterText = Pick<Character, "description" | "name"> & {
  /** Left out, the saved one stays. */
  kind?: Kind | undefined;
};

const IN_ORDER = [asc(characters.createdAt), asc(characters.id)];

/** The whole library, in the order the characters were added. */
export const listCharacters = (db: Database): Character[] =>
  db
    .select()
    .from(characters)
    .orderBy(...IN_ORDER)
    .all();

/** The characters that an episode uses, in the order they were added to the library. */
export const listCast = (db: Database, episodeId: EpisodeId): Character[] =>
  db
    .select({ character: characters })
    .from(characters)
    .innerJoin(episodeCharacters, eq(episodeCharacters.characterId, characters.id))
    .where(eq(episodeCharacters.episodeId, episodeId))
    .orderBy(...IN_ORDER)
    .all()
    .map(({ character }) => character);

/** The projects that chose the character. */
export const listProjectsOf = (db: Database, id: CharacterId): ProjectId[] =>
  db
    .select()
    .from(projectCharacters)
    .where(eq(projectCharacters.characterId, id))
    .all()
    .map(({ projectId }) => projectId);

export const findCharacter = (db: Database, id: CharacterId): Character | undefined =>
  db.select().from(characters).where(eq(characters.id, id)).get();

export const insertCharacter = (
  db: Database,
  { world = DEFAULT_WORLD, ...text }: CharacterText & { world?: WorldId },
): Character => {
  const character = {
    ...text,
    approvedAt: null,
    createdAt: new Date(),
    facePhoto: null,
    id: characterIdSchema.parse(randomUUID()),
    kind: text.kind ?? null,
    picture: null,
    voice: null,
    world,
  };
  db.insert(characters).values(character).run();
  return character;
};

export const updateCharacter = (db: Database, id: CharacterId, text: CharacterText): void => {
  db.update(characters).set(text).where(eq(characters.id, id)).run();
};

export const chooseVoice = (db: Database, id: CharacterId, voice: string): void => {
  db.update(characters).set({ voice }).where(eq(characters.id, id)).run();
};

/** Only the next drawing uses it, so the sheets keep their approval. */
export const setFacePhoto = (db: Database, id: CharacterId, photo: PictureName | null): void => {
  db.update(characters).set({ facePhoto: photo }).where(eq(characters.id, id)).run();
};

export const deleteCharacter = (db: Database, id: CharacterId): void => {
  db.delete(characters).where(eq(characters.id, id)).run();
};

const changeIdentity = (
  db: Database,
  id: CharacterId,
  sheet: { approvedAt: null; picture?: PictureName },
): void => {
  db.transaction((tx) => {
    tx.update(characters).set(sheet).where(eq(characters.id, id)).run();
    tx.update(looks).set({ approvedAt: null }).where(eq(looks.characterId, id)).run();
  });
};

/** Its outfit sheets no longer show the approved person, so they lose their approval too. */
export const withdrawIdentity = (db: Database, id: CharacterId): void => {
  changeIdentity(db, id, { approvedAt: null });
};

/** Replaces the identity sheet. The new picture and the outfit sheets need approval again. */
export const saveIdentity = (db: Database, id: CharacterId, picture: PictureName): void => {
  changeIdentity(db, id, { approvedAt: null, picture });
};

/** False when the sheet now shows another picture than the one that was approved. */
export const approveIdentity = (db: Database, id: CharacterId, picture: PictureName): boolean =>
  db
    .update(characters)
    .set({ approvedAt: new Date() })
    .where(and(eq(characters.id, id), eq(characters.picture, picture)))
    .returning()
    .all().length > 0;
