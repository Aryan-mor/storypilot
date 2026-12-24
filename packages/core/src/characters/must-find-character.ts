import type { CharacterId } from "@packages/db/characters/character-id";
import { findCharacter } from "@packages/db/characters/query";
import type { Character } from "@packages/db/characters/table";
import type { Database } from "@packages/db/database";
import { CHARACTER_GONE } from "../problem";

export const mustFindCharacter = (db: Database, id: CharacterId): Character => {
  const character = findCharacter(db, id);
  if (!character) {
    throw new Error(CHARACTER_GONE);
  }
  return character;
};
