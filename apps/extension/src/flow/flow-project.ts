import {
  flowProjectPathSchema,
  NEW_FLOW_PROJECT,
  type FlowProjectChoice,
  type FlowProjectPath,
} from "@packages/protocol/flow-project";

const TEST_PROJECT_KEY = "flowProjectPath";
const FLOW_ORIGIN = "https://flow.google.com";
/** On Flow's home page the script makes a new project. */
const HOME_PATH = "/";

export const saveTestProject = (path: FlowProjectPath): Promise<void> =>
  chrome.storage.local.set({ [TEST_PROJECT_KEY]: path });

export const forgetTestProject = (): Promise<void> => chrome.storage.local.remove(TEST_PROJECT_KEY);

const testProjectPath = async (): Promise<string> => {
  const stored = await chrome.storage.local.get(TEST_PROJECT_KEY);
  return flowProjectPathSchema.safeParse(stored[TEST_PROJECT_KEY]).data ?? HOME_PATH;
};

/** Where the picture is made. Without a choice it is StoryPilot's own project for tests. */
export const flowUrl = async (choice: FlowProjectChoice | undefined): Promise<string> => {
  const path = choice === NEW_FLOW_PROJECT ? HOME_PATH : (choice ?? (await testProjectPath()));
  return `${FLOW_ORIGIN}${path}`;
};
