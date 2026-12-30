import type { PictureFile } from "@packages/pictures/picture-file";
import { runAbortable } from "../run-abortable";
import type { PictureSource, PictureTask } from "./picture-source";

/** A source for anything that answers one request with one picture. Stop aborts the signal. */
export const createRequestSource = (
  make: (task: PictureTask, signal: AbortSignal) => Promise<PictureFile>,
): PictureSource => ({
  start: (task, hooks) => ({
    ok: true,
    step: "making",
    stop: runAbortable((signal) => make(task, signal), hooks.onFile, hooks.onFailed),
  }),
});
