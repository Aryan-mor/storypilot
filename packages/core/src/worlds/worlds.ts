import { kindSchema } from "@packages/db/worlds/world-id";
import { isBuiltInKind, type BuiltInWorld, type Kind } from "@packages/db/worlds/worlds";
import { ANIME } from "./anime";
import { REAL } from "./real";
import { WEBTOON } from "./webtoon";
import type { KindWords, World } from "./world";

/** The worlds of the app live in code, so that an update can improve their words. */
export const WORLDS: Record<BuiltInWorld, World> = { anime: ANIME, real: REAL, webtoon: WEBTOON };

/** The kinds of a world, in the order the app offers them. */
export const kindsOf = (world: World): Kind[] =>
  Object.keys(world.kinds).map((id) => kindSchema.parse(id));

export const kindWords = (world: World, kind: Kind): KindWords => {
  const words = world.kinds[kind];
  if (!words) {
    throw new Error(`The ${world.name} world has no ${isBuiltInKind(kind) ? kind : "such kind"}`);
  }
  return words;
};
