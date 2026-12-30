import type { Problem } from "@packages/core/problem";

/** The problem to show, or an empty text when the command worked. */
export const problemOf = (result: Problem | { ok: true }): string =>
  result.ok ? "" : result.problem;

/**
 * A tool can fail to even start (the outer result), or start and then fail (the value it
 * resolves to, for a tool such as `episodeCovers.generateBackground` that reports a job this way).
 */
export const toolProblemOf = (
  result: Problem | { ok: true; value: Problem | { ok: true } },
): string => {
  if (!result.ok) {
    return result.problem;
  }
  return problemOf(result.value);
};

/** For loaders, where a problem means that the page cannot be shown. */
export const valueOf = <Value>(result: Problem | { ok: true; value: Value }): Value => {
  if (!result.ok) {
    throw new Error(result.problem);
  }
  return result.value;
};
