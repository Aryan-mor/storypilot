import type { Action, Card, Language } from "./reel";

interface CardWords {
  /** What the narrator asks the viewer to do. */
  asks: Record<Action, (number: string) => string>;
  /** What the card shows. */
  badges: Record<Action, (number: string) => string>;
  digits: string;
  option: (ordinal: string, ask: string, text: string) => string;
  ordinals: readonly string[];
}

const CARD_WORDS: Record<Language, CardWords> = {
  en: {
    asks: {
      comment: (number) => `comment ${number}`,
      like: () => "like",
      share: () => "share",
    },
    badges: {
      comment: (number) => `💬 Comment ${number}`,
      like: () => "👍 Like",
      share: () => "🔁 Share",
    },
    digits: "0123456789",
    option: (ordinal, ask, text) => `For option ${ordinal}, ${ask}: ${text}.`,
    ordinals: ["one", "two", "three"],
  },
  fa: {
    asks: {
      comment: (number) => `عدد ${number} رو کامنت بذار`,
      like: () => "لایک کن",
      share: () => "ریشیر کن",
    },
    badges: {
      comment: (number) => `💬 کامنت کن ${number}`,
      like: () => "👍 لایک",
      share: () => "🔁 ریشیر",
    },
    digits: "۰۱۲۳۴۵۶۷۸۹",
    option: (ordinal, ask, text) => `برای گزینه‌ی ${ordinal} ${ask}: ${text}.`,
    ordinals: ["اول", "دوم", "سوم"],
  },
};

const optionNumber = (position: number, language: Language): string =>
  CARD_WORDS[language].digits.charAt(position + 1);

export const badgeText = (action: Action, position: number, language: Language): string =>
  CARD_WORDS[language].badges[action](optionNumber(position, language));

/** What the narrator says over the card: the question, then how to vote for each option. */
export const cardNarration = ({ options, question }: Card, language: Language): string => {
  const { asks, option, ordinals } = CARD_WORDS[language];
  const spoken = options.map(({ action, text }, position) => {
    const ask = asks[action](optionNumber(position, language));
    return option(ordinals[position] ?? "", ask, text.trim().replace(/[.!?؟…]+$/u, ""));
  });
  return [question.trim(), ...spoken].join(" ");
};
