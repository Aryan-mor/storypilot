import type { Database } from "@packages/db/database";
import { listKinds, listOwnWorlds } from "@packages/db/worlds/query";
import type { OwnKind, OwnWorld } from "@packages/db/worlds/table";
import { BUILT_IN_WORLDS, type BuiltInWorld, type Kind } from "@packages/db/worlds/worlds";
import { listAddedKinds } from "./added-kinds";
import { BUILT_IN_COPIES } from "./built-in-copies";
import type { World } from "./world";
import { kindsOf, kindWords, WORLDS } from "./worlds";

const describeOwnKind = ({ createdAt: _at, picture, worldId: _worldId, ...kind }: OwnKind) => ({
  ...kind,
  isBuiltIn: false,
  // A child and an animal are drawn from words, so a picture from before says nothing.
  picture: kind.subject === "adult" ? picture : null,
});

export const describeOwnWorld = (db: Database, { createdAt: _createdAt, ...world }: OwnWorld) => ({
  ...world,
  isBuiltIn: false,
  kinds: listKinds(db, world.id).map(describeOwnKind),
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

const describeShippedKind = (world: World, id: Kind) => {
  const { body = "", clothes, firstDescription, name, subject } = kindWords(world, id);
  // The app brings their outfit pictures with it.
  return { body, clothes, firstDescription, id, isBuiltIn: true, name, picture: null, subject };
};

export const describeBuiltInWorld = (db: Database, id: BuiltInWorld) => {
  const world = WORLDS[id];
  return {
    ...lookOf(id),
    id,
    isBuiltIn: true,
    kinds: [
      ...kindsOf(world).map((kind) => describeShippedKind(world, kind)),
      ...listAddedKinds(db, id).map(describeOwnKind),
    ],
    medium: BUILT_IN_COPIES[id].medium,
    name: world.name,
  };
};

/** Those of the app first, then those of the user. */
export const describeWorlds = (db: Database) => [
  ...BUILT_IN_WORLDS.map((id) => describeBuiltInWorld(db, id)),
  ...listOwnWorlds(db).map((world): WorldView => describeOwnWorld(db, world)),
];
