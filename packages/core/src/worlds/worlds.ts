import { KINDS, type Kind, type WorldId } from "@packages/db/worlds/worlds";
import { ANIME } from "./anime";
import { REAL } from "./real";
import { WEBTOON } from "./webtoon";
import type { KindWords, World } from "./world";

export const WORLDS: Record<WorldId, World> = { anime: ANIME, real: REAL, webtoon: WEBTOON };

/** The kinds of a world, in the order the app offers them. */
export const kindsOf = (world: WorldId): Kind[] =>
  KINDS.filter((kind) => WORLDS[world].kinds[kind]);

export const kindWords = (world: WorldId, kind: Kind): KindWords => {
  const words = WORLDS[world].kinds[kind];
  if (!words) {
    throw new Error(`The ${WORLDS[world].name} world has no ${kind}`);
  }
  return words;
};
