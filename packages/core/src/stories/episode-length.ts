import { isQuestionEnding, type EpisodeEnding } from "@packages/db/scripts/endings";
import { CARD_PACE } from "@packages/render/timeline";
import { MAX_SHOTS } from "../scripts/script-limits";

/** Shortest end card, from the render timeline. */
export const CARD_MINIMUM_SECONDS = CARD_PACE.minimum;

/**
 * A vote card reads the question, how to vote, and 2 or 3 options. Fifteen seconds covers a short
 * vote; the writer is also told to keep those lines short.
 */
export const VOTE_CARD_RESERVE_SECONDS = 15;

const SECONDS_PER_SHOT = { max: 4, min: 5 } as const;

/** Reserve one tenth of the time before the end card for pauses. */
const PAUSE_SHARE_DIVISOR = 10;

export const cardReserveSeconds = (ending: EpisodeEnding): number =>
  isQuestionEnding(ending) ? VOTE_CARD_RESERVE_SECONDS : CARD_MINIMUM_SECONDS;

/** Estimated pause time before the end card. */
export const pauseReserveSeconds = (maxSeconds: number, ending: EpisodeEnding): number => {
  const budget = Math.max(0, maxSeconds - cardReserveSeconds(ending));
  return Math.ceil(budget / PAUSE_SHARE_DIVISOR);
};

export const spokenMaxSeconds = (maxSeconds: number, ending: EpisodeEnding): number =>
  Math.floor(maxSeconds - cardReserveSeconds(ending) - pauseReserveSeconds(maxSeconds, ending));

/** Shot counts Gemini is asked for. A script outside of them is still accepted. */
export const wantedShots = (
  minSeconds: number,
  spokenMax: number,
): { max: number; min: number } => {
  const min = Math.max(1, Math.round(minSeconds / SECONDS_PER_SHOT.min));
  const max = Math.min(MAX_SHOTS, Math.max(min, Math.round(spokenMax / SECONDS_PER_SHOT.max)));
  return { max, min };
};

const isWholeSeconds = (value: number): boolean => Number.isInteger(value) && value >= 1;

/** Empty when the pair can be saved. */
export const lengthProblem = (minSeconds: number, maxSeconds: number): string => {
  if (!isWholeSeconds(minSeconds) || !isWholeSeconds(maxSeconds)) {
    return "Use whole seconds of at least 1";
  }
  if (minSeconds >= maxSeconds) {
    return "The minimum must be less than the maximum";
  }
  if (minSeconds > spokenMaxSeconds(maxSeconds, "question")) {
    return "Leave enough time for the pauses and the end card";
  }
  return "";
};

export const mustValidLength = (minSeconds: number, maxSeconds: number): void => {
  const problem = lengthProblem(minSeconds, maxSeconds);
  if (problem) {
    throw new Error(problem);
  }
};
