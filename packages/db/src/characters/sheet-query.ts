import { and, asc, eq, inArray } from "drizzle-orm";
import type { Database } from "../database";
import type { PictureName } from "../pictures/picture-name";
import type { CharacterId } from "./character-id";
import type { SheetKind } from "./sheet-kinds";
import { characterSheets, type CharacterSheet } from "./table";

const isSheet = (characterId: CharacterId, kind: SheetKind) =>
  and(eq(characterSheets.characterId, characterId), eq(characterSheets.kind, kind));

export const listSheets = (db: Database, characterId: CharacterId): CharacterSheet[] =>
  db
    .select()
    .from(characterSheets)
    .where(eq(characterSheets.characterId, characterId))
    .orderBy(asc(characterSheets.kind))
    .all();

export const findSheet = (
  db: Database,
  characterId: CharacterId,
  kind: SheetKind,
): CharacterSheet | undefined =>
  db.select().from(characterSheets).where(isSheet(characterId, kind)).get();

/** Replaces the sheet of this kind. The new picture is not approved yet. */
export const saveSheet = (
  db: Database,
  characterId: CharacterId,
  kind: SheetKind,
  picture: PictureName,
): void => {
  const sheet = { approvedAt: null, characterId, kind, picture };
  db.insert(characterSheets)
    .values(sheet)
    .onConflictDoUpdate({
      set: sheet,
      target: [characterSheets.characterId, characterSheets.kind],
    })
    .run();
};

export const deleteSheet = (db: Database, characterId: CharacterId, kind: SheetKind): void => {
  db.delete(characterSheets).where(isSheet(characterId, kind)).run();
};

/** False when the sheet now shows another picture than the one that was approved. */
export const approveSheet = (
  db: Database,
  characterId: CharacterId,
  kind: SheetKind,
  picture: PictureName,
): boolean =>
  db
    .update(characterSheets)
    .set({ approvedAt: new Date() })
    .where(and(isSheet(characterId, kind), eq(characterSheets.picture, picture)))
    .returning()
    .all().length > 0;

export const withdrawApprovals = (
  db: Database,
  characterId: CharacterId,
  kinds: readonly SheetKind[],
): void => {
  db.update(characterSheets)
    .set({ approvedAt: null })
    .where(and(eq(characterSheets.characterId, characterId), inArray(characterSheets.kind, kinds)))
    .run();
};
