import type { Language } from "../episodes/languages";

/** Used when a story has no saved follow invite for that language. */
export const DEFAULT_FOLLOW_TEXTS = {
  en: "Follow so you don't miss the next episode.",
  fa: "فالو کن تا قسمت بعد رو از دست ندی.",
};

const DEFAULTS: Partial<Record<Language, string>> = {
  de: "Folge, damit du die nächste Folge nicht verpasst.",
  ...DEFAULT_FOLLOW_TEXTS,
  tr: "Sonraki bölümü kaçırmamak için takip et.",
};

/** The default follow invite of a language, or the English one for a language without its own. */
export const defaultFollowText = (language: Language): string =>
  DEFAULTS[language] ?? DEFAULT_FOLLOW_TEXTS.en;
