import { isQuestionEnding, type EpisodeEnding } from "@packages/db/scripts/endings";
import { OPTION_COUNT } from "./script-limits";

/** A question ending needs a question and 2 or 3 options. The other endings need neither. */
export const voteReady = ({
  ending,
  options,
  question,
}: {
  ending: EpisodeEnding;
  options: readonly string[];
  question: string;
}): boolean =>
  !isQuestionEnding(ending) ||
  (question.trim() !== "" &&
    options.length >= OPTION_COUNT.min &&
    options.length <= OPTION_COUNT.max &&
    options.every((option) => option.trim() !== ""));
