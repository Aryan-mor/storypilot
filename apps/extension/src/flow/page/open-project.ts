import { findAll, findOne, isTrueSoon, textOf, waitFor } from "./dom";
import { missing } from "./flow-problem";
import { SELECTORS, TEXTS } from "./selectors";

const TIMEOUT_MS = 30_000;

const isInProject = (): boolean => location.pathname.startsWith("/project/");

const isComposerReady = (): boolean =>
  isInProject() && findOne(SELECTORS.promptBox) !== null && findOne(SELECTORS.settings) !== null;

const findNewProject = (): HTMLElement | undefined =>
  findAll("button").find((button) => TEXTS.newProject.test(textOf(button)));

/** Waits for the open project, or makes one when the tab shows Flow's home page. */
export const openProject = async (signal: AbortSignal): Promise<string> => {
  if (!isInProject()) {
    const button = await waitFor(findNewProject, TIMEOUT_MS, signal);
    if (!button) {
      throw missing("the New project button");
    }
    button.click();
  }
  if (!(await isTrueSoon(isComposerReady, TIMEOUT_MS, signal))) {
    throw missing("the prompt box");
  }
  return location.pathname;
};
