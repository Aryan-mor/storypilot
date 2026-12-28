import { createHash } from "node:crypto";
import type { PictureFile } from "@packages/protocol/files";
import { NEW_FLOW_PROJECT } from "@packages/protocol/flow-project";
import type { PictureStep } from "@packages/protocol/picture-options";
import type { JobDoor } from "../../extension-link/chrome-jobs";
import { startFlowJob } from "../../flow/flow-job";
import { createOutcome, failureCode, refusalError, type Plan, type Reply, type Run } from "../run";
import { now } from "../wire";
import type { FlowProjectStore } from "./flow-project";
import { readPicture } from "./picture-bytes";
import type { PictureTask } from "./picture-request";

/**
 * From these steps on, Flow can have the picture. `waitingForPress` is not one of them: the button
 * was not pressed, and waiting for a caller that left would hold the line.
 */
const SENT_STEPS: ReadonlySet<PictureStep | "inLine"> = new Set([
  "preparing",
  "making",
  "waitingForRetry",
  "saving",
]);

const pictureReply = ({ bytes, mediaType }: PictureFile): Reply => {
  const facts = readPicture(bytes);
  return {
    body: {
      created: now(),
      data: [{ b64Json: Buffer.from(bytes).toString("base64") }],
      outputFormat: mediaType.replace("image/", ""),
      size: facts && `${facts.width}x${facts.height}`,
    },
    events: [],
  };
};

/** Starts the job. Throws when nothing started. */
const askFlow = (
  jobs: JobDoor,
  project: FlowProjectStore,
  task: PictureTask,
  onProgress: () => void,
): Run => {
  const { fail, outcome, succeed } = createOutcome();
  let step: PictureStep | "inLine" = "inLine";
  const started = startFlowJob(
    jobs,
    { ...task, flowProject: () => project.read() ?? NEW_FLOW_PROJECT },
    {
      onFailed: (problem, isWarning = false, reason) => {
        fail(failureCode(isWarning, reason), problem);
      },
      onFile: (file) => {
        succeed(() => pictureReply(file));
      },
      onOpened: (path) => {
        project.write(path);
      },
      onStep: (next) => {
        step = next;
        onProgress();
      },
    },
  );
  if (!started.ok) {
    throw refusalError(started);
  }
  step = started.step;

  return {
    cancel: () => {
      started.stop();
      fail("request_stopped", "The request was stopped.");
    },
    isSent: () => SENT_STEPS.has(step),
    outcome,
    progress: () => ({ kind: "picture", step }),
  };
};

export const planPicture = (jobs: JobDoor, project: FlowProjectStore, task: PictureTask): Plan => ({
  // Not the body: a form is written differently each time it is sent.
  content: JSON.stringify([
    task.request,
    ...task.references.map(({ bytes }) => createHash("sha256").update(bytes).digest("hex")),
  ]),
  start: (onProgress) => askFlow(jobs, project, task, onProgress),
});
