import type { Span } from "./speech";

/** The furthest a boundary may be from where the letters put it, as a share of all speech. */
const MAX_ERROR = 0.08;
/** The chosen pause must be this many times nearer than the next one, or the choice is a guess. */
const MIN_LEAD = 2;

/** Letters and digits only: spaces, joiners and punctuation are not spoken. */
export const countLetters = (text: string): number => text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;

/** The running total after each value, as a share of the whole. */
const runningShares = (values: readonly number[]): number[] => {
  const total = values.reduce((sum, value) => sum + value, 0);
  let sum = 0;
  return values.map((value) => (sum += value) / total);
};

const findPause = (pauses: readonly number[], expected: number): number | undefined => {
  const [nearest, next] = pauses
    .map((share, index) => ({ error: Math.abs(share - expected), index }))
    .sort((a, b) => a.error - b.error);
  if (!nearest || nearest.error > MAX_ERROR) {
    return undefined;
  }
  return next && next.error < nearest.error * MIN_LEAD ? undefined : nearest.index;
};

/**
 * Finds which spans speak each text. Speech takes about as long as its letters, so each text ends at
 * the pause nearest to its share of the letters. Undefined when that does not settle it.
 */
export const matchSpeech = (
  spans: readonly Span[],
  texts: readonly string[],
): Span[][] | undefined => {
  const pauses = runningShares(spans.map(({ end, start }) => end - start)).slice(0, -1);
  const groups: Span[][] = [];
  let from = 0;
  for (const expected of runningShares(texts.map(countLetters)).slice(0, -1)) {
    const pause = findPause(pauses, expected);
    if (pause === undefined || pause < from) {
      return undefined;
    }
    groups.push(spans.slice(from, pause + 1));
    from = pause + 1;
  }
  return from < spans.length ? [...groups, spans.slice(from)] : undefined;
};
