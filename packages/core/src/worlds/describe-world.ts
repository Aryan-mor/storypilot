import type { Database } from "@packages/db/database";
import { listKinds, listOwnWorlds } from "@packages/db/worlds/query";
import type { OwnWorld } from "@packages/db/worlds/table";
import { BUILT_IN_WORLDS, type BuiltInWorld } from "@packages/db/worlds/worlds";
import { kindsOf, kindWords, WORLDS } from "./worlds";

export const describeOwnWorld = (db: Database, { createdAt: _createdAt, ...world }: OwnWorld) => ({
  ...world,
  isBuiltIn: false,
  kinds: listKinds(db, world.id).map(({ createdAt: _at, worldId: _worldId, ...kind }) => kind),
});

type WorldView = ReturnType<typeof describeOwnWorld>;

const describeBuiltInWorld = (id: BuiltInWorld) => {
  const world = WORLDS[id];
  return {
    background: "",
    face: "",
    id,
    isBuiltIn: true,
    kinds: kindsOf(world).map((kind) => {
      const { body = "", clothes, firstDescription, name } = kindWords(world, kind);
      // The app brings their outfit pictures with it.
      return { body, clothes, firstDescription, id: kind, name, picture: null };
    }),
    medium: id === "real" ? ("photo" as const) : ("drawing" as const),
    name: world.name,
    style: world.shot.style.join(" "),
  };
};

/** Those of the app first, then those of the user. */
export const describeWorlds = (db: Database) => [
  ...BUILT_IN_WORLDS.map(describeBuiltInWorld),
  ...listOwnWorlds(db).map((world): WorldView => describeOwnWorld(db, world)),
];
