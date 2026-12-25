import type { CharacterId, LookId } from "@packages/db/characters/character-id";
import { findLook, listLooks } from "@packages/db/characters/look-query";
import { findCharacter } from "@packages/db/characters/query";
import type { Character, Look } from "@packages/db/characters/table";
import type { Database } from "@packages/db/database";
import { CHARACTER_GONE, LOOK_GONE } from "../problem";

export const mustFindCharacter = (db: Database, id: CharacterId): Character => {
  const character = findCharacter(db, id);
  if (!character) {
    throw new Error(CHARACTER_GONE);
  }
  return character;
};

export const mustFindLook = (db: Database, id: LookId): Look => {
  const look = findLook(db, id);
  if (!look) {
    throw new Error(LOOK_GONE);
  }
  return look;
};

/** The look that scripts use when they name no other. */
export const firstLook = (db: Database, id: CharacterId): Look => {
  const [look] = listLooks(db, id);
  if (!look) {
    throw new Error(LOOK_GONE);
  }
  return look;
};
