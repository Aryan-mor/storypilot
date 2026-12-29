import { isVoteCard, type Card, type Language } from "./reel";

/** Title of an end card that has no vote. */
export const endTitle = (
  ending: "end_of_story" | "to_be_continued",
  language: Language,
): string => {
  if (ending === "end_of_story") {
    return language === "fa" ? "پایان" : "The End";
  }
  return language === "fa" ? "ادامه دارد" : "To be continued";
};

interface CardWords {
  badge: (number: string) => string;
  digits: string;
  option: (ordinal: string, text: string) => string;
  ordinals: readonly string[];
  vote: string;
}

const CARD_WORDS: Record<Language, CardWords> = {
  en: {
    badge: (number) => `💬 Comment ${number}`,
    digits: "0123456789",
    option: (ordinal, text) => `Option ${ordinal}: ${text}.`,
    ordinals: ["one", "two", "three"],
    vote: "Comment a number to vote.",
  },
  fa: {
    badge: (number) => `💬 کامنت کن ${number}`,
    digits: "۰۱۲۳۴۵۶۷۸۹",
    option: (ordinal, text) => `گزینه‌ی ${ordinal}: ${text}.`,
    ordinals: ["اول", "دوم", "سوم"],
    vote: "با کامنت عدد گزینه رای بده.",
  },
};

const optionNumber = (position: number, language: Language): string =>
  CARD_WORDS[language].digits.charAt(position + 1);

export const badgeText = (position: number, language: Language): string =>
  CARD_WORDS[language].badge(optionNumber(position, language));

/** What the narrator says over the card: the question and how to vote, or only the title. */
export const cardNarration = (card: Card, language: Language): string => {
  if (!isVoteCard(card)) {
    return card.title;
  }
  const { options, question } = card;
  const { option, ordinals, vote } = CARD_WORDS[language];
  const spoken = options.map(({ text }, position) =>
    option(ordinals[position] ?? "", text.trim().replace(/[.!?؟…]+$/u, "")),
  );
  return [question.trim(), vote, ...spoken].join(" ");
};
