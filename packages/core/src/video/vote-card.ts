import { storyLanguage, type Language } from "@packages/db/episodes/languages";
import type { EpisodeEnding } from "@packages/db/scripts/endings";
import { continueInvite, endTitle } from "@packages/render/card-words";
import type { Card } from "@packages/render/reel";

export { storyLanguage };

export const voteCard = ({
  options,
  question,
}: {
  options: readonly string[];
  question: string;
}): Card => {
  if (options.length > 3) {
    throw new Error("A vote has at most three options");
  }
  return {
    options: options.map((text) => ({ action: "comment", text })),
    question,
  };
};

/** The vote card, the continuation title with its invitation, or the end-of-story title. */
export const endingCard = (
  script: { ending?: EpisodeEnding; options: readonly string[]; question: string },
  language: Language,
): Card => {
  const ending = script.ending ?? "question";
  if (ending === "to_be_continued") {
    return { invite: continueInvite(language), title: endTitle(ending, language) };
  }
  if (ending === "end_of_story") {
    return { title: endTitle(ending, language) };
  }
  return voteCard(script);
};

export type { Language };
