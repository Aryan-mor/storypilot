import type { ChromeJobs } from "@packages/bridge/extension-link/chrome-jobs";
import { startFlowJob } from "@packages/bridge/flow/flow-job";
import type { PictureSource } from "./picture-source";

/** Has Google Flow make the picture, through the Chrome extension. */
export const createFlowSource = (chrome: ChromeJobs): PictureSource => ({
  start: ({ references, request, target }, hooks) =>
    startFlowJob(
      chrome,
      { flowProject: () => target?.project, references, request },
      {
        ...hooks,
        onOpened: (path) => {
          target?.onOpened(path);
        },
      },
    ),
});
