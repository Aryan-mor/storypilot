/** The languages in which a story can be told. */
export const LANGUAGES = ["fa", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

const ARABIC_LETTER = /\p{Script=Arabic}/u;

/** An episode without a language is told apart by the letters of its question, or of its hook. */
export const storyLanguage = (language: Language | null, sample: string): Language =>
  language ?? (ARABIC_LETTER.test(sample) ? "fa" : "en");

/** The other language that an episode can also be told in. */
export const otherLanguage = (language: Language): Language => (language === "fa" ? "en" : "fa");
