import type { CharacterId } from "@packages/db/characters/character-id";
import { listCast } from "@packages/db/characters/query";
import type { Character } from "@packages/db/characters/table";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { ScriptContent } from "@packages/db/scripts/query";
import { firstLook } from "../characters/must-find-character";

export const NARRATOR = "narrator";

/** The characters under short keys, because Gemini does not copy a name exactly every time. */
export type Cast = ReadonlyMap<string, Character & { outfit: string }>;

export const readCast = (db: Database, episodeId: EpisodeId): Cast =>
  new Map(
    listCast(db, episodeId).map((character, index) => [
      `c${index + 1}`,
      { ...character, outfit: firstLook(db, character.id).outfit },
    ]),
  );

/** Everyone who is seen or heard in a script. */
export const peopleOf = ({ scenes }: ScriptContent): ReadonlySet<CharacterId> =>
  new Set(
    scenes
      .flatMap(({ shots }) => shots)
      .flatMap(({ characters, lines }) => [...characters, ...lines.map(({ speaker }) => speaker)])
      .filter((id) => id !== null),
  );

export const keyOf = (cast: Cast, id: CharacterId | null): string => {
  const entry = [...cast].find(([, character]) => character.id === id);
  return entry?.[0] ?? NARRATOR;
};
