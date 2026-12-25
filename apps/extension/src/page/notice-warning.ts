import { findAll, textOf } from "./dom";
import { PageProblem } from "./page-problem";
import { findWarning } from "./warnings";

/** The warning that a site shows now, in words for the user. */
export const readNoticeWarning = (site: string, selector: string): PageProblem | undefined => {
  const warning = findWarning(findAll(selector).map(textOf));
  return warning === undefined
    ? undefined
    : new PageProblem(`${site} says: ${warning.slice(0, 300)}`, true);
};
