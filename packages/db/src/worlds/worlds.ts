/** A world says how everything in a story is drawn. */
export const WORLD_IDS = ["real", "anime", "webtoon"] as const;
export type WorldId = (typeof WORLD_IDS)[number];

export const DEFAULT_WORLD: WorldId = "real";

/** What a character is, which decides the basic outfit on their own sheet. */
export const KINDS = ["woman", "man", "demon"] as const;
export type Kind = (typeof KINDS)[number];
