import type { Language } from "../episodes/languages";

/** Used when a story has no saved follow invite for that language. */
export const DEFAULT_FOLLOW_TEXTS = {
  en: "Follow so you don't miss the next episode.",
  fa: "فالو کن تا قسمت بعد رو از دست ندی.",
} as const satisfies Record<Language, string>;
