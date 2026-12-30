import { flowProjectPathSchema, type FlowProjectPath } from "@packages/protocol/flow-project";
import { findAll, findOne, isTrueSoon, pause, textOf, waitFor } from "../../page/dom";
import { toSitePath } from "../../page/site-path";
import { missing } from "./flow-site";
import { leavePictureView } from "./picture-view";
import { SELECTORS, TEXTS } from "./selectors";

const TIMEOUT_MS = 30_000;

const isInProject = (): boolean => toSitePath(location.pathname).startsWith("/project/");

const isComposerReady = (): boolean =>
  isInProject() && findOne(SELECTORS.promptBox) !== null && findOne(SELECTORS.settings) !== null;

const findNewProject = (): HTMLElement | undefined =>
  findAll("button").find((button) => TEXTS.newProject.test(textOf(button)));

/** Flow shows this link instead of a project that does not exist. */
const findWayBack = (): HTMLElement | undefined =>
  findAll("a").find((link) => TEXTS.backToProjects.test(textOf(link)));

const findWayIn = (): "ready" | HTMLElement | undefined => {
  if (isComposerReady()) {
    return "ready";
  }
  return isInProject() ? undefined : findNewProject();
};

/** The home page's Projects tab, while another tab is selected. */
const findClosedProjectsTab = (): HTMLElement | undefined => {
  if (isInProject()) {
    return undefined;
  }
  return findAll(SELECTORS.tab).find(
    (tab) => TEXTS.projectsTab.test(textOf(tab)) && tab.getAttribute("aria-selected") !== "true",
  );
};

const findWayInOrTab = (): "ready" | HTMLElement | undefined =>
  findWayIn() ?? findClosedProjectsTab();

/** Flow's home page can be on a tab without the New project button, such as Quick Flows. */
const showProjects = async (signal: AbortSignal): Promise<void> => {
  if (findWayIn() || !findClosedProjectsTab()) {
    return;
  }
  await pause(signal);
  // Looked for again, because the button or the selected tab may show up late.
  if (!findWayIn()) {
    findClosedProjectsTab()?.click();
  }
};

/** Waits for the open project. Makes one on Flow's home page, or when the project is gone. */
export const openProject = async (signal: AbortSignal): Promise<FlowProjectPath> => {
  await leavePictureView(signal);
  await waitFor(() => findWayBack() ?? findWayInOrTab(), TIMEOUT_MS, signal);
  if (findWayBack()) {
    await pause(signal);
    findWayBack()?.click();
    await waitFor(findWayInOrTab, TIMEOUT_MS, signal);
  }
  await showProjects(signal);
  const wayIn = await waitFor(findWayIn, TIMEOUT_MS, signal);
  if (!wayIn) {
    throw missing(isInProject() ? "the prompt box" : "the New project button");
  }
  if (wayIn !== "ready") {
    await pause(signal);
    findNewProject()?.click();
    if (!(await isTrueSoon(isComposerReady, TIMEOUT_MS, signal))) {
      throw missing("the prompt box");
    }
  }
  return flowProjectPathSchema.parse(toSitePath(location.pathname));
};
