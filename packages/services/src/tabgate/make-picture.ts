import type { PictureFile } from "@packages/pictures/picture-file";
import { PICTURE_STEPS, type PictureStep } from "@packages/pictures/picture-options";
import type { PictureRequest } from "@packages/pictures/picture-request";
import { toPictureFile } from "../picture-file";
import { PICTURE_PIXELS } from "../picture-pixels";
import { TABGATE_PICTURE_MODEL } from "./address";
import { tabgateHeaders } from "./headers";
import { onNewValue, stepName } from "./reporting";
import { runRequest } from "./run-request";
import { pictureResultSchema } from "./schemas";
import type { TabgateConnection } from "./tabgate-http";
import { toWireJson } from "./wire";

export interface TabgatePictureJob {
  accounts?: readonly string[] | undefined;
  model?: string | undefined;
  /** The name of the Flow project in tabgate. */
  project?: string | undefined;
  references: readonly PictureFile[];
  request: PictureRequest;
}

export interface TabgatePictureHooks {
  /** The Flow project that was opened, also when the picture fails afterwards. */
  onFlowProject?: ((path: string) => void) | undefined;
  onStep?: ((step: PictureStep) => void) | undefined;
  retryMs?: number | undefined;
  signal: AbortSignal;
}

const toDataUrl = ({ bytes, mediaType }: PictureFile): string =>
  `data:${mediaType};base64,${Buffer.from(bytes).toString("base64")}`;

const toBody = ({ model = TABGATE_PICTURE_MODEL, references, request }: TabgatePictureJob) => ({
  model,
  prompt: request.prompt,
  size: PICTURE_PIXELS[request.size][request.shape],
  ...(references.length > 0 && {
    images: references.map((file) => ({ imageUrl: toDataUrl(file) })),
  }),
});

/** Has Google Flow make one picture through tabgate. */
export const makeTabgatePicture = async (
  connection: TabgateConnection,
  job: TabgatePictureJob,
  { onFlowProject, onStep, retryMs, signal }: TabgatePictureHooks,
): Promise<PictureFile> => {
  const step = onNewValue(onStep);
  const project = onNewValue(onFlowProject);
  const { data } = await runRequest(
    connection,
    {
      body: toWireJson(toBody(job)),
      headers: tabgateHeaders({ accounts: job.accounts, project: job.project }),
      path: job.references.length > 0 ? "/v1/images/edits" : "/v1/images/generations",
      result: pictureResultSchema,
    },
    {
      onView: (view) => {
        project(view.flowProject);
        step(stepName(PICTURE_STEPS, view.step));
      },
      retryMs,
      signal,
    },
  );
  return toPictureFile(Buffer.from(data[0].b64Json, "base64"));
};
