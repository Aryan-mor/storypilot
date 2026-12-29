import type { OwnKindId, OwnWorldId } from "./world-id";

/** A world says how everything in a story is drawn. These come with the app. */
export const BUILT_IN_WORLDS = ["real", "anime", "webtoon"] as const;
export type BuiltInWorld = (typeof BUILT_IN_WORLDS)[number];
export type WorldId = BuiltInWorld | OwnWorldId;

export const DEFAULT_WORLD = "real" satisfies WorldId;

/** The kinds of the worlds of the app. A kind says what a character is. */
export const BUILT_IN_KINDS = ["woman", "man", "demon", "girl", "boy"] as const;
export type BuiltInKind = (typeof BUILT_IN_KINDS)[number];
export type Kind = BuiltInKind | OwnKindId;

export const isBuiltInWorld = (id: WorldId): id is BuiltInWorld =>
  BUILT_IN_WORLDS.some((one) => one === id);

export const isBuiltInKind = (id: Kind): id is BuiltInKind =>
  BUILT_IN_KINDS.some((one) => one === id);

/** What a kind is, which decides the words about its body and clothes. */
export const SUBJECTS = ["adult", "child", "animal"] as const;
export type Subject = (typeof SUBJECTS)[number];

/** Whether the pictures of a world of the user are photos or drawings. */
export const MEDIUMS = ["drawing", "photo"] as const;
export type Medium = (typeof MEDIUMS)[number];
