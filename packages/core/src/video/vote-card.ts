import type { Language } from "@packages/db/episodes/languages";
import type { Action, Card } from "@packages/render/reel";

/** What viewers do to vote for an option, by its position. */
const ACTIONS_IN_ORDER = ["like", "comment", "share"] as const satisfies readonly Action[];
const ARABIC_LETTER = /\p{Script=Arabic}/u;

export const voteCard = ({
  options,
  question,
}: {
  options: readonly string[];
  question: string;
}): Card => ({
  options: options.map((text, position) => {
    const action = ACTIONS_IN_ORDER[position];
    if (!action) {
      throw new Error("A vote has at most three options");
    }
    return { action, text };
  }),
  question,
});

/** An episode without a language is told apart by the letters of its question. */
export const storyLanguage = (language: Language | null, question: string): Language =>
  language ?? (ARABIC_LETTER.test(question) ? "fa" : "en");
