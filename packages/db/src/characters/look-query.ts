import { and, asc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { Database } from "../database";
import type { PictureName } from "../pictures/picture-name";
import { lookIdSchema, type CharacterId, type LookId } from "./character-id";
import { looks, type Look } from "./table";

export type LookText = Pick<Look, "name" | "outfit">;

/** In the order they were added. */
export const listLooks = (db: Database, characterId: CharacterId): Look[] =>
  db
    .select()
    .from(looks)
    .where(eq(looks.characterId, characterId))
    .orderBy(asc(looks.createdAt), looks.id)
    .all();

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
});

export const insertLook = (db: Database, characterId: CharacterId, text: LookText): Look => {
  const look = newLook(characterId, text);
  db.insert(looks).values(look).run();
  return look;
};

export const updateLook = (db: Database, id: LookId, text: LookText): void => {
  db.update(looks).set(text).where(eq(looks.id, id)).run();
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
