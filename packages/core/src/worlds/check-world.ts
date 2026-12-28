import type { Database } from "@packages/db/database";
import { DEFAULT_WORLD, type Kind, type WorldId } from "@packages/db/worlds/worlds";
import { mustFindWorld } from "./must-find-world";
import { kindWords } from "./worlds";

/** Throws for a kind that the world does not have. */
export const checkKind = (db: Database, world: WorldId, kind: Kind): void => {
  kindWords(mustFindWorld(db, world), kind);
};

const nameOf = (db: Database, id: WorldId): string => mustFindWorld(db, id).name;

/** An episode takes only what belongs to the world of its story. */
export const checkWorld = (
  db: Database,
  { name, world }: { name: string; world: WorldId },
  wanted: WorldId,
): void => {
  if (world !== wanted) {
    throw new Error(
      `"${name}" belongs to the ${nameOf(db, world)} world, not to ${nameOf(db, wanted)}`,
    );
  }
};

/** The world of a new item, from what the caller and the things around it say. */
export const worldOfNew = (db: Database, ...said: readonly (WorldId | undefined)[]): WorldId => {
  const [world = DEFAULT_WORLD, other] = new Set(said.filter((one) => one !== undefined));
  if (other) {
    throw new Error(
      `This would be in two worlds, ${nameOf(db, world)} and ${nameOf(db, other)}. Leave world out, or use what belongs to one world`,
    );
  }
  // Also tells an unknown id apart from a world.
  mustFindWorld(db, world);
  return world;
};
