import type { PictureFile } from "@packages/pictures/picture-file";
import type { PictureProject } from "../stories/picture-project";

/** One clip to make. Its id was saved before, so that it is never paid for twice. */
export interface FlowOrder {
  endFrame?: PictureFile | undefined;
  /** False when it may already have gone out, and then it is not sent again. */
  mayPost: boolean;
  project: PictureProject;
  prompt: string;
  requestId: string;
  startFrame: PictureFile;
}

export interface FlowHooks {
  /** Runs once it is certain that Flow got it. */
  onSent: () => void;
  /** True once it is to stop. Only what Flow did not get is cancelled. */
  shouldStop: () => boolean;
  /** Ends the following and cancels nothing. */
  signal: AbortSignal;
}

export type FlowOutcome =
  | { file: string; state: "done" }
  | { code: string; isSent: boolean; problem: string; state: "failed" }
  | { state: "unknown" };

/** Where clips are made. */
export interface FlowSource {
  /** Cancels the request unless Flow already got it. */
  cancel: (requestId: string) => Promise<void>;
  /** Throws why no clip can be made now. Gives whose requests the ids belong to. */
  check: () => Promise<string>;
  /** Makes the clip, or takes up the one with this id. Throws when it cannot be asked. */
  run: (order: FlowOrder, hooks: FlowHooks) => Promise<FlowOutcome>;
}
