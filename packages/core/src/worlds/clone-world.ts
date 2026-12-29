import type { PictureName } from "@packages/db/pictures/picture-name";
import { insertKind, insertOwnWorld, listKinds, type KindText } from "@packages/db/worlds/query";
import type { OwnWorld } from "@packages/db/worlds/table";
import { isBuiltInKind, isBuiltInWorld, type WorldId } from "@packages/db/worlds/worlds";
import type { CoreContext } from "../define-command";
import { listAddedKinds } from "./added-kinds";
import { BUILT_IN_COPIES } from "./built-in-copies";
import { mustFindOwnWorld } from "./must-find-world";
import { checkWorldName, copyName } from "./world-names";
import { kindsOf, kindWords, WORLDS } from "./worlds";

interface Source {
  kinds: (KindText & { picture: PictureName | null })[];
  words: Omit<OwnWorld, "createdAt" | "id">;
}

const readBuiltIn = ({ copyOutfit, db }: CoreContext, id: keyof typeof WORLDS): Source => {
  const world = WORLDS[id];
  const { bodies, ...words } = BUILT_IN_COPIES[id];
  const shipped = kindsOf(world)
    .filter(isBuiltInKind)
    .map((kind) => {
      const { clothes, firstDescription, name, subject } = kindWords(world, kind);
      // An animal is drawn from words. A child takes the outfit picture that the app brings.
      const picture = subject === "animal" ? null : (copyOutfit?.(id, kind) ?? null);
      return { body: bodies[kind] ?? "", clothes, firstDescription, name, picture, subject };
    });
  return {
    kinds: [...shipped, ...listAddedKinds(db, id)],
    words: { ...words, name: world.name },
  };
};

const readSource = (context: CoreContext, id: WorldId): Source => {
  if (isBuiltInWorld(id)) {
    return readBuiltIn(context, id);
  }
  const { createdAt: _createdAt, id: _id, ...words } = mustFindOwnWorld(context.db, id);
  return { kinds: listKinds(context.db, id), words };
};

/** A new world of the user with the words, kinds and outfit pictures of another one. */
export const cloneWorld = (context: CoreContext, id: WorldId, name?: string): OwnWorld => {
  const { db } = context;
  if (name !== undefined) {
    checkWorldName(db, name);
  }
  const { kinds, words } = readSource(context, id);
  return db.transaction(() => {
    const world = insertOwnWorld(db, { ...words, name: name ?? copyName(db, words.name) });
    for (const { body, clothes, firstDescription, name: kindName, picture, subject } of kinds) {
      const text = { body, clothes, firstDescription, name: kindName, subject };
      insertKind(db, world.id, text, picture);
    }
    return world;
  });
};
