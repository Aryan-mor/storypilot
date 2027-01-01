import type { CharacterId } from "@packages/db/characters/character-id";
import { listStoryLooks } from "@packages/db/characters/look-query";
import { listCast } from "@packages/db/characters/query";
import type { Character, Look } from "@packages/db/characters/table";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { PersonContent, ScriptContent, ShotContent } from "@packages/db/scripts/query";
import { mustFindEpisode } from "../episodes/must-find-episode";

export const NARRATOR = "narrator";

export interface CastMember extends Character {
  /** Those that the story can use. */
  looks: readonly Look[];
}

/** The characters under short keys, because Gemini does not copy a name exactly every time. */
export type Cast = ReadonlyMap<string, CastMember>;

export const readCast = (db: Database, episodeId: EpisodeId): Cast => {
  const { storyId } = mustFindEpisode(db, episodeId);
  return new Map(
    listCast(db, episodeId).map((character, index) => [
      `c${index + 1}`,
      { ...character, looks: listStoryLooks(db, character.id, storyId) },
    ]),
  );
};

const peopleOfShot = ({ characters, lines }: ShotContent): (CharacterId | null)[] => [
  ...characters.map(({ id }) => id),
  ...lines.map(({ speaker }) => speaker),
];

/** Everyone who is seen, placed in a scene or heard in a script. */
export const peopleOf = ({ scenes }: ScriptContent): ReadonlySet<CharacterId> =>
  new Set(
    scenes
      .flatMap(({ positions = [], shots }) => [
        ...positions.map(({ characterId }) => characterId),
        ...shots.flatMap(peopleOfShot),
      ])
      .filter((id) => id !== null),
  );

export const keyOf = (cast: Cast, id: CharacterId | null): string => {
  const entry = [...cast].find(([, character]) => character.id === id);
  return entry?.[0] ?? NARRATOR;
};

/** The key of a look, such as "c1.2". "c1" alone is the character in their own clothes. */
export const lookKey = (characterKey: string, index: number): string =>
  `${characterKey}.${index + 2}`;

/** The key of a character in their own clothes, the key of a look, or the name of a new one. */
export const personKey = (cast: Cast, { id, look: name }: PersonContent): string => {
  const key = keyOf(cast, id);
  const index = cast.get(key)?.looks.findIndex((look) => look.name === name) ?? -1;
  if (name === null) {
    return key;
  }
  return index === -1 ? name : lookKey(key, index);
};

/** Reads the key of a character or of one of their looks. */
export const findPerson = (cast: Cast, key: string): PersonContent | undefined => {
  for (const [characterKey, { id, looks }] of cast) {
    if (key === characterKey) {
      return { id, look: null };
    }
    const look = looks.find((_look, index) => key === lookKey(characterKey, index));
    if (look) {
      return { id, look: look.name };
    }
  }
  return undefined;
};
