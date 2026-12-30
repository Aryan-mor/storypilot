import { isVoteCard, type Card, type Language, type TitleInvite } from "./reel";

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

const CONTINUE_INVITE: Record<Language, TitleInvite> = {
  en: {
    line: 'For the next episode, comment: "MORE"',
    sentence: "For the next episode, comment:",
    spoken: "For the next episode, comment MORE.",
    word: "MORE",
  },
  fa: {
    line: "برای قسمت بعد کامنت کن: ادامه",
    sentence: "برای قسمت بعد کامنت کن:",
    spoken: "برای قسمت بعد کامنت کن: ادامه.",
    word: "ادامه",
  },
};

/** Asks the viewer to comment for the next episode. */
export const continueInvite = (language: Language): TitleInvite => CONTINUE_INVITE[language];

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

/** What the narrator says over the card: the vote, the title and invitation, or only the title. */
export const cardNarration = (card: Card, language: Language): string => {
  if (!isVoteCard(card)) {
    return card.invite ? `${card.title}. ${card.invite.spoken}` : card.title;
  }
  const { options, question } = card;
  const { option, ordinals, vote } = CARD_WORDS[language];
  const spoken = options.map(({ text }, position) =>
    option(ordinals[position] ?? "", text.trim().replace(/[.!?؟…]+$/u, "")),
  );
  return [question.trim(), vote, ...spoken].join(" ");
};
