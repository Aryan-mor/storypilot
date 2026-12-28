import type { Database } from "@packages/db/database";
import { listKinds, listOwnWorlds } from "@packages/db/worlds/query";
import type { OwnWorld } from "@packages/db/worlds/table";
import { BUILT_IN_WORLDS, type BuiltInWorld } from "@packages/db/worlds/worlds";
import { BUILT_IN_COPIES } from "./built-in-copies";
import { kindsOf, kindWords, WORLDS } from "./worlds";

export const describeOwnWorld = (db: Database, { createdAt: _createdAt, ...world }: OwnWorld) => ({
  ...world,
  isBuiltIn: false,
  kinds: listKinds(db, world.id).map(({ createdAt: _at, worldId: _worldId, ...kind }) => kind),
});

type WorldView = ReturnType<typeof describeOwnWorld>;

/** The words of a world in their parts. Those of Real are one text, which is not split. */
const lookOf = (id: BuiltInWorld) => {
  if (id === "real") {
    return { background: "", face: "", style: WORLDS.real.shot.style.join(" ") };
  }
  const { background, face, style } = BUILT_IN_COPIES[id];
  return { background, face, style };
};

const describeBuiltInWorld = (id: BuiltInWorld) => {
  const world = WORLDS[id];
  return {
    ...lookOf(id),
    id,
    isBuiltIn: true,
    kinds: kindsOf(world).map((kind) => {
      const { body = "", clothes, firstDescription, name } = kindWords(world, kind);
      // The app brings their outfit pictures with it.
      return { body, clothes, firstDescription, id: kind, name, picture: null };
    }),
    medium: BUILT_IN_COPIES[id].medium,
    name: world.name,
  };
};

/** Those of the app first, then those of the user. */
export const describeWorlds = (db: Database) => [
  ...BUILT_IN_WORLDS.map(describeBuiltInWorld),
  ...listOwnWorlds(db).map((world): WorldView => describeOwnWorld(db, world)),
];
