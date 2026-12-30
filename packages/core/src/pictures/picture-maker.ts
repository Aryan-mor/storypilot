import { randomUUID } from "node:crypto";
import path from "node:path";
import type { PictureName } from "@packages/db/pictures/picture-name";
import type { PictureFile } from "@packages/pictures/picture-file";
import type { PictureStep } from "@packages/pictures/picture-options";
import { onlyProblem, toProblem, type Problem } from "../problem";
import { savePicture } from "./picture-files";
import type { PictureHooks, PictureSource, PictureTask } from "./picture-source";

export type PictureState =
  | { file: PictureFile; path: string; state: "done" }
  | { isWarning: boolean; problem: string; state: "failed" }
  | { state: "idle" }
  /** `inLine` while a request of another program still runs in Chrome. */
  | { state: "working"; step: PictureStep | "inLine" };

/** How a picture that was started came to its end. */
export type PictureOutcome =
  | { isWarning: boolean; problem: string; state: "failed" }
  | { state: "done" }
  | { state: "stopped" };

interface PictureMakerOptions {
  folder: string;
  onChange: (state: PictureState) => void;
  /** The user looked at Flow after its warning. */
  onWarningSeen?: (() => void) | undefined;
  /** Read at each start, because the user can choose another one between two pictures. */
  source: () => PictureSource;
  /** A warning from Flow that was not looked at before the app closed. */
  warning?: string | undefined;
}

interface PictureOrderInput extends PictureTask {
  /** Runs once, after the next picture may start. */
  onEnd?: (outcome: PictureOutcome) => void;
  /** Runs when the picture is in the folder. What it throws is shown to the user. */
  onSaved?: (picture: PictureName) => void;
}

export interface PictureMaker {
  /** Forgets the last result, also a warning from Flow, so the next picture may start. */
  clear: () => void;
  start: (input: PictureOrderInput) => Problem | { ok: true };
  state: () => PictureState;
  stop: () => void;
}

interface Job {
  id: string;
  input: PictureOrderInput;
  stop: () => void;
}

export const BUSY = "StoryPilot is already drawing pictures. Wait, or stop it.";

/** Has one picture made at a time. It never starts one again by itself. */
export const createPictureMaker = ({
  folder,
  onChange,
  onWarningSeen,
  source,
  warning,
}: PictureMakerOptions): PictureMaker => {
  let state: PictureState = warning
    ? { isWarning: true, problem: warning, state: "failed" }
    : { state: "idle" };
  let job: Job | undefined;

  const show = (next: PictureState): void => {
    state = next;
    onChange(next);
  };

  const fail = (id: string, problem: string, isWarning = false): void => {
    if (job?.id !== id) {
      return;
    }
    const { onEnd } = job.input;
    job = undefined;
    show({ isWarning, problem, state: "failed" });
    onEnd?.({ isWarning, problem, state: "failed" });
  };

  const save = async (id: string, file: PictureFile): Promise<void> => {
    try {
      const picture = await savePicture(folder, id, file);
      if (job?.id !== id) {
        return;
      }
      const { onEnd, onSaved } = job.input;
      onSaved?.(picture);
      job = undefined;
      show({ file, path: path.join(folder, picture), state: "done" });
      onEnd?.({ state: "done" });
    } catch (error) {
      fail(id, toProblem(error).problem);
    }
  };

  const hooksFor = (id: string): PictureHooks => ({
    onFailed: (problem, isWarning) => {
      fail(id, problem, isWarning);
    },
    onFile: (file) => {
      void save(id, file);
    },
    onStep: (step) => {
      if (job?.id === id) {
        show({ state: "working", step });
      }
    },
  });

  return {
    clear: () => {
      if (job) {
        return;
      }
      if (state.state === "failed" && state.isWarning) {
        onWarningSeen?.();
      }
      show({ state: "idle" });
    },
    start: (input) => {
      if (state.state === "failed" && state.isWarning) {
        const problem = "Flow showed a warning. Look at it in Flow first, then continue here.";
        return { ok: false, problem };
      }
      if (job) {
        return { ok: false, problem: BUSY };
      }
      const id = randomUUID();
      const started = source().start(input, hooksFor(id));
      if (!started.ok) {
        return onlyProblem(started);
      }
      job = { id, input, stop: started.stop };
      show({ state: "working", step: started.step });
      return { ok: true };
    },
    state: () => state,
    stop: () => {
      if (!job) {
        return;
      }
      const { input, stop } = job;
      job = undefined;
      stop();
      show({ state: "idle" });
      input.onEnd?.({ state: "stopped" });
    },
  };
};
