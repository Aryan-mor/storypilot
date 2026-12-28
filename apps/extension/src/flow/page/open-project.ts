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

/** Waits for the open project. Makes one on Flow's home page, or when the project is gone. */
export const openProject = async (signal: AbortSignal): Promise<FlowProjectPath> => {
  await leavePictureView(signal);
  await waitFor(() => findWayBack() ?? findWayIn(), TIMEOUT_MS, signal);
  if (findWayBack()) {
    await pause(signal);
    findWayBack()?.click();
  }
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
