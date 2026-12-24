/** The languages in which a story can be told. */
export const LANGUAGES = ["fa", "en"] as const;
export type Language = (typeof LANGUAGES)[number];
