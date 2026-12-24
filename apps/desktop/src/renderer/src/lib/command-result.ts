import type { Problem } from "@packages/core/problem";

/** The problem to show, or an empty text when the command worked. */
export const problemOf = (result: Problem | { ok: true }): string =>
  result.ok ? "" : result.problem;

/** For loaders, where a problem means that the page cannot be shown. */
export const valueOf = <Value>(result: Problem | { ok: true; value: Value }): Value => {
  if (!result.ok) {
    throw new Error(result.problem);
  }
  return result.value;
};
