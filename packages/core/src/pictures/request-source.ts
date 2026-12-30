import type { PictureFile } from "@packages/pictures/picture-file";
import type { PictureStep } from "@packages/pictures/picture-options";
import { runAbortable, unlessAborted } from "../run-abortable";
import type { PictureSource, PictureTask } from "./picture-source";

/**
 * A source for anything that answers one request with one picture. Stop aborts the signal.
 * `onStep` is only for work that has waited for something first.
 */
export const createRequestSource = (
  make: (
    task: PictureTask,
    signal: AbortSignal,
    onStep: (step: PictureStep) => void,
  ) => Promise<PictureFile>,
): PictureSource => ({
  usesTabgate: false,
  start: (task, hooks) => ({
    ok: true,
    step: "making",
    stop: runAbortable(
      (signal) => make(task, signal, unlessAborted(signal, hooks.onStep)),
      hooks.onFile,
      hooks.onFailed,
    ),
  }),
});
