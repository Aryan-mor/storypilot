import { z } from "zod";

const LATIN_DIGITS = "0123456789";

interface CardWords {
  badge: (number: string) => string;
  digits: string;
  option: (ordinal: string, text: string) => string;
  ordinals: readonly string[];
  vote: string;
}

interface LanguageInfo {
  cards: CardWords;
  /** End titles drawn on a card that has no vote. */
  endings: { endOfStory: string; toBeContinued: string };
  name: string;
  direction: "ltr" | "rtl";
  /** BCP 47 tag for the voice service. */
  speech: string;
  /** How the AI must write spoken lines in this language. */
  writing: string;
}

export const LANGUAGES = ["en", "fa", "de", "tr"] as const;
export type Language = (typeof LANGUAGES)[number];

/** Every language a story can use. A new one is one more entry here. */
export const LANGUAGE_CATALOG = {
  de: {
    cards: {
      badge: (number: string) => `💬 Kommentiere ${number}`,
      digits: LATIN_DIGITS,
      option: (ordinal: string, text: string) => `Option ${ordinal}: ${text}.`,
      ordinals: ["eins", "zwei", "drei"],
      vote: "Kommentiere eine Zahl, um abzustimmen.",
    },
    direction: "ltr",
    endings: { endOfStory: "Ende", toBeContinued: "Fortsetzung folgt" },
    name: "German",
    speech: "de-DE",
    writing: "natural spoken German, never literary",
  },
  en: {
    cards: {
      badge: (number: string) => `💬 Comment ${number}`,
      digits: LATIN_DIGITS,
      option: (ordinal: string, text: string) => `Option ${ordinal}: ${text}.`,
      ordinals: ["one", "two", "three"],
      vote: "Comment a number to vote.",
    },
    direction: "ltr",
    endings: { endOfStory: "The End", toBeContinued: "To be continued" },
    name: "English",
    speech: "en-US",
    writing: "natural spoken English, never literary",
  },
  fa: {
    cards: {
      badge: (number: string) => `💬 کامنت کن ${number}`,
      digits: "۰۱۲۳۴۵۶۷۸۹",
      option: (ordinal: string, text: string) => `گزینه‌ی ${ordinal}: ${text}.`,
      ordinals: ["اول", "دوم", "سوم"],
      vote: "با کامنت عدد گزینه رای بده.",
    },
    direction: "rtl",
    endings: { endOfStory: "پایان", toBeContinued: "ادامه دارد" },
    name: "Persian",
    speech: "fa-IR",
    writing: "colloquial spoken Persian (محاوره‌ای), never literary",
  },
  tr: {
    cards: {
      badge: (number: string) => `💬 ${number} yaz`,
      digits: LATIN_DIGITS,
      option: (ordinal: string, text: string) => `${ordinal}. seçenek: ${text}.`,
      ordinals: ["bir", "iki", "üç"],
      vote: "Oy vermek için bir sayı yaz.",
    },
    direction: "ltr",
    endings: { endOfStory: "Son", toBeContinued: "Devam edecek" },
    name: "Turkish",
    speech: "tr-TR",
    writing: "natural spoken Turkish, never literary",
  },
} as const satisfies Record<Language, LanguageInfo>;

export const languageSchema = z.enum(LANGUAGES);

export const languageName = (language: Language): string => LANGUAGE_CATALOG[language].name;

export const languageDirection = (language: Language): "ltr" | "rtl" =>
  LANGUAGE_CATALOG[language].direction;

export const languageWriting = (language: Language): string => LANGUAGE_CATALOG[language].writing;

/** Preselected when a story is created: English original, and Persian as well. */
export const DEFAULT_ORIGINAL_LANGUAGE: Language = "en";
export const DEFAULT_STORY_LANGUAGES: readonly Language[] = ["en", "fa"];

const ARABIC_LETTER = /\p{Script=Arabic}/u;

/** An episode without a language is told apart by the letters of its question, or of its hook. */
export const storyLanguage = (language: Language | null, sample: string): Language =>
  language ?? (ARABIC_LETTER.test(sample) ? "fa" : "en");
