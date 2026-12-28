import { findOne, isTrueSoon, pause, waitFor } from "../../page/dom";
import { PageProblem } from "../../page/page-problem";
import { toSitePath } from "../../page/site-path";
import { SELECTORS } from "./selectors";

const TIMEOUT_MS = 10_000;

/** One picture over the whole page. It has no prompt box, so nothing can be made from there. */
export const isPictureOpen = (): boolean =>
  /^\/project\/[^/]+\/edit\//.test(toSitePath(location.pathname));

const isBack = (): boolean => !isPictureOpen() && findOne(SELECTORS.promptBox) !== null;

/** Goes back to the project from an opened picture. Says whether one was open. */
export const leavePictureView = async (signal: AbortSignal): Promise<boolean> => {
  if (!isPictureOpen()) {
    return false;
  }
  await waitFor(() => findOne(SELECTORS.back), TIMEOUT_MS, signal);
  await pause(signal);
  findOne(SELECTORS.back)?.click();
  if (!(await isTrueSoon(isBack, TIMEOUT_MS, signal))) {
    throw new PageProblem("Go back to the project in the StoryPilot tab, then try again.");
  }
  return true;
};
