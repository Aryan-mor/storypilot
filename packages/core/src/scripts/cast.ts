import type { CharacterId } from "@packages/db/characters/character-id";
import type { Character } from "@packages/db/characters/table";

export const NARRATOR = "narrator";

/** The characters under short keys, because Gemini does not copy a name exactly every time. */
export type Cast = ReadonlyMap<string, Character>;

export const createCast = (characters: readonly Character[]): Cast =>
  new Map(characters.map((character, index) => [`c${index + 1}`, character]));

export const keyOf = (cast: Cast, id: CharacterId | null): string => {
  const entry = [...cast].find(([, character]) => character.id === id);
  return entry?.[0] ?? NARRATOR;
};
