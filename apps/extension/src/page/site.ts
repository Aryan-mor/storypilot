import { findOne } from "./dom";
import { PageProblem } from "./page-problem";

/** Finds what must be in the page of a site, or says what is missing. */
export const createSite = (name: string) => {
  const missing = (what: string): PageProblem =>
    new PageProblem(
      `StoryPilot could not find ${what} in ${name}. ${name} must be in English, or its page changed.`,
    );

  const need = (selector: string, what: string): HTMLElement => {
    const element = findOne(selector);
    if (!element) {
      throw missing(what);
    }
    return element;
  };

  return { missing, need };
};
