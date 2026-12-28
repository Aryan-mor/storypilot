import type { Database } from "@packages/db/database";
import { findKind, findOwnWorld, listKinds } from "@packages/db/worlds/query";
import type { OwnKind, OwnWorld } from "@packages/db/worlds/table";
import { isBuiltInKind, isBuiltInWorld, type Kind, type WorldId } from "@packages/db/worlds/worlds";
import { ownWorld } from "./own-world";
import type { World } from "./world";
import { WORLDS } from "./worlds";

export const mustFindOwnWorld = (db: Database, id: WorldId): OwnWorld => {
  if (isBuiltInWorld(id)) {
    throw new Error("The worlds that come with the app cannot be changed");
  }
  const world = findOwnWorld(db, id);
  if (!world) {
    throw new Error("There is no such world");
  }
  return world;
};

export const mustFindKind = (db: Database, id: Kind): OwnKind => {
  const kind = isBuiltInKind(id) ? undefined : findKind(db, id);
  if (!kind) {
    throw new Error("There is no such kind in the worlds that you made");
  }
  return kind;
};

/** The words of a world of the app or of the user. */
export const mustFindWorld = (db: Database, id: WorldId): World => {
  if (isBuiltInWorld(id)) {
    return WORLDS[id];
  }
  return ownWorld(mustFindOwnWorld(db, id), listKinds(db, id));
};
