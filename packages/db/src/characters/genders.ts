/** Decides which clothes a character wears on their sheet when the description names none. */
export const GENDERS = ["woman", "man"] as const;
export type Gender = (typeof GENDERS)[number];
