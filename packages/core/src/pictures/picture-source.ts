import type { PictureFile } from "@packages/pictures/picture-file";
import type { PictureStep } from "@packages/pictures/picture-options";
import type { PictureRequest } from "@packages/pictures/picture-request";
import type { Problem } from "../problem";
import type { FlowTarget } from "../stories/flow-target";

/** What a source needs to make one picture. */
export interface PictureTask {
  references: readonly PictureFile[];
  request: PictureRequest;
  /** Without a target, Flow makes the picture in the extension's own test project. */
  target?: FlowTarget | undefined;
}

export interface PictureHooks {
  onFailed: (problem: string, isWarning?: boolean) => void;
  onFile: (file: PictureFile) => void;
  onStep: (step: PictureStep) => void;
}

/** Makes one picture. */
export interface PictureSource {
  /** Never runs a hook before it returns, or the queue would hear of the end before the start. */
  start: (
    task: PictureTask,
    hooks: PictureHooks,
  ) => Problem | { ok: true; step: PictureStep | "inLine"; stop: () => void };
}
