import type { Database } from "@packages/db/database";
import { listOwnWorlds } from "@packages/db/worlds/query";
import { MAX_WORLD_NAME_LENGTH } from "./world-limits";
import { WORLDS } from "./worlds";

interface Named {
  id?: string;
  name: string;
}

const isTaken = (others: readonly Named[], name: string, id?: string): boolean =>
  others.some(
    (other) =>
      (id === undefined || other.id !== id) && other.name.toLowerCase() === name.toLowerCase(),
  );

/** Throws when another of them has the name. `id` is the one that keeps or changes it. */
export const checkName = (name: string, others: readonly Named[], id?: string): void => {
  if (isTaken(others, name, id)) {
    throw new Error(`There is already one with the name "${name}"`);
  }
};

const allWorlds = (db: Database): Named[] => [...Object.values(WORLDS), ...listOwnWorlds(db)];

export const checkWorldName = (db: Database, name: string, id?: string): void => {
  checkName(name, allWorlds(db), id);
};

/** The first free name such as "Anime copy" or "Anime copy 2". */
export const copyName = (db: Database, source: string): string => {
  const others = allWorlds(db);
  for (let number = 1; ; number += 1) {
    const suffix = number === 1 ? " copy" : ` copy ${number}`;
    const name = `${source.slice(0, MAX_WORLD_NAME_LENGTH - suffix.length).trimEnd()}${suffix}`;
    if (!isTaken(others, name)) {
      return name;
    }
  }
};
