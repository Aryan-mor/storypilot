import type { PictureFile } from "@packages/pictures/picture-file";
import type { PictureStep } from "@packages/pictures/picture-options";
import type { PictureRequest } from "@packages/pictures/picture-request";
import type { Problem } from "../problem";
import type { PictureProject } from "../stories/picture-project";

/** What a source needs to make one picture. */
export interface PictureTask {
  references: readonly PictureFile[];
  request: PictureRequest;
  /** Without a target, a source that keeps projects uses one for tests. */
  target?: PictureProject | undefined;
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
  /** A warning of Google holds back only the sources that go through tabgate. */
  usesTabgate: boolean;
}
