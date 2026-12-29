import type { Database } from "@packages/db/database";
import type { Kind, WorldId } from "@packages/db/worlds/worlds";
import { checkChildWords } from "../worlds/child-safety";
import { mustFindWorld } from "../worlds/must-find-world";
import { subjectOf } from "../worlds/subject-of";

/** Refuses words that a child cannot be drawn with, already when they are saved. */
export const checkChildText = (
  db: Database,
  { kind, world }: { kind: Kind | null; world: WorldId },
  ...texts: readonly string[]
): void => {
  if (subjectOf(mustFindWorld(db, world), kind) === "child") {
    checkChildWords(...texts);
  }
};
