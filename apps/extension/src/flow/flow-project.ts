import { projectPathSchema } from "./flow-messages";

const PROJECT_KEY = "flowProjectPath";
const FLOW_ORIGIN = "https://flow.google.com";

export const saveFlowProject = (path: string): Promise<void> =>
  chrome.storage.local.set({ [PROJECT_KEY]: path });

export const forgetFlowProject = (): Promise<void> => chrome.storage.local.remove(PROJECT_KEY);

/** The Flow project that StoryPilot made, or the home page, where the first one is made. */
export const flowUrl = async (): Promise<string> => {
  const stored = await chrome.storage.local.get(PROJECT_KEY);
  const path = projectPathSchema.safeParse(stored[PROJECT_KEY]).data ?? "/";
  return `${FLOW_ORIGIN}${path}`;
};
