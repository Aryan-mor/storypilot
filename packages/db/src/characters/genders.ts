/** Decides which clothes a character wears on their own sheet. */
export const GENDERS = ["woman", "man"] as const;
export type Gender = (typeof GENDERS)[number];
