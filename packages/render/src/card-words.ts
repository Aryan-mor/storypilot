import { LANGUAGE_CATALOG, type Language } from "@packages/db/episodes/languages";
import { isVoteCard, type Card } from "./reel";

/** Title of an end card that has no vote. */
export const endTitle = (ending: "end_of_story" | "to_be_continued", language: Language): string =>
  ending === "end_of_story"
    ? LANGUAGE_CATALOG[language].endings.endOfStory
    : LANGUAGE_CATALOG[language].endings.toBeContinued;

const optionNumber = (position: number, language: Language): string =>
  LANGUAGE_CATALOG[language].cards.digits.charAt(position + 1);

export const badgeText = (position: number, language: Language): string =>
  LANGUAGE_CATALOG[language].cards.badge(optionNumber(position, language));

/** What the narrator says over the card: the question and how to vote, or only the title. */
export const cardNarration = (card: Card, language: Language): string => {
  if (!isVoteCard(card)) {
    return card.title;
  }
  const { options, question } = card;
  const { option, ordinals, vote } = LANGUAGE_CATALOG[language].cards;
  const spoken = options.map(({ text }, position) =>
    option(ordinals[position] ?? "", text.trim().replace(/[.!?؟…]+$/u, "")),
  );
  return [question.trim(), vote, ...spoken].join(" ");
};
