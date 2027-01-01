import type { PictureSource, PictureTask } from "@packages/core/pictures/picture-source";
import { runAbortable, unlessAborted } from "@packages/core/run-abortable";
import type { PictureFile } from "@packages/pictures/picture-file";
import type { PictureStep } from "@packages/pictures/picture-options";
import { makeTabgatePicture } from "@packages/services/tabgate/make-picture";
import {
  jobError,
  NOT_CONNECTED,
  proveTabgate,
  useFlowProject,
  type TabgateSourceTools,
} from "./tabgate-job";
import type { TabgateSettings } from "./tabgate-store";

interface Drawing {
  onStep: (step: PictureStep) => void;
  settings: TabgateSettings;
  signal: AbortSignal;
  task: PictureTask;
}

const draw = async (
  { accounts, retryMs }: TabgateSourceTools,
  { onStep, settings, signal, task: { references, request, target } }: Drawing,
): Promise<PictureFile> => {
  const connection = await proveTabgate(settings);
  const onFlowProject = target ? await useFlowProject(connection, target) : undefined;
  return makeTabgatePicture(
    connection,
    {
      accounts: accounts(),
      model: settings.pictureModel,
      project: target?.name,
      references,
      request,
    },
    { onFlowProject, onStep, retryMs, signal },
  );
};

/** Has Google Flow make the picture, through tabgate. */
export const createTabgatePictureSource = (tools: TabgateSourceTools): PictureSource => ({
  usesTabgate: true,
  start: (task, hooks) => {
    const settings = tools.connection();
    if (!settings) {
      return { ok: false, problem: NOT_CONNECTED };
    }
    const work = (stopped: AbortSignal): Promise<PictureFile> =>
      tools.jobs.run(stopped, async (signal) => {
        const onStep = unlessAborted(signal, hooks.onStep);
        try {
          return await draw(tools, { onStep, settings, signal, task });
        } catch (error) {
          throw jobError(error);
        }
      });
    return { ok: true, step: "inLine", stop: runAbortable(work, hooks.onFile, hooks.onFailed) };
  },
});
