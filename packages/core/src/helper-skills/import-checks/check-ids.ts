/** The checks that run when a sequence script is imported. Each one belongs to a built-in skill. */
export const IMPORT_CHECK_IDS = [
  "silent-stretch",
  "first-line-timing",
  "wardrobe-conflict",
  "dialogue-coverage",
] as const;

export type ImportCheckId = (typeof IMPORT_CHECK_IDS)[number];
