import path from "node:path";
import type { PictureName } from "@packages/db/pictures/picture-name";
import {
  collectFiles,
  splitFile,
  toFileInfo,
  type FileCollector,
  type PictureFile,
} from "@packages/protocol/files";
import type { JobReport } from "@packages/protocol/jobs";
import type { PictureStep } from "@packages/protocol/picture-options";
import type { PictureRequest } from "@packages/protocol/pictures";
import type { ChromeJob, ChromeJobs } from "../extension-link/chrome-jobs";
import { toProblem, type Problem } from "../problem";
import type { FlowTarget } from "../stories/flow-target";
import { savePicture } from "./picture-files";

export type PictureState =
  | { file: PictureFile; path: string; state: "done" }
  | { isWarning: boolean; problem: string; state: "failed" }
  | { state: "idle" }
  | { state: "working"; step: PictureStep };

/** How a picture that was started came to its end. */
export type PictureOutcome =
  | { isWarning: boolean; problem: string; state: "failed" }
  | { state: "done" }
  | { state: "stopped" };

interface PictureMakerOptions {
  chrome: ChromeJobs;
  folder: string;
  onChange: (state: PictureState) => void;
  /** A warning from Flow that was not looked at before the app closed. */
  warning?: string | undefined;
}

interface PictureOrderInput {
  /** Runs once, after the next picture may start. */
  onEnd?: (outcome: PictureOutcome) => void;
  /** Runs when the picture is in the folder. What it throws is shown to the user. */
  onSaved?: (picture: PictureName) => void;
  references: readonly PictureFile[];
  request: PictureRequest;
  /** Without a target, the picture is made in the extension's own test project. */
  target?: FlowTarget | undefined;
}

export interface PictureMaker {
  /** Forgets the last result, also a warning from Flow, so the next picture may start. */
  clear: () => void;
  start: (input: PictureOrderInput) => Problem | { ok: true };
  state: () => PictureState;
  stop: () => void;
}

interface Job {
  chrome: ChromeJob;
  collector?: FileCollector;
  input: PictureOrderInput;
}

const INTERRUPTED =
  "The connection to Chrome was lost. Look in Flow before you try again, because the picture may be there.";

/** Has one picture made in Flow at a time. It never starts one again by itself. */
export const createPictureMaker = ({
  chrome,
  folder,
  onChange,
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

  const end = (): void => {
    job?.chrome.end();
    job = undefined;
  };

  const fail = (problem: string, isWarning = false): void => {
    const onEnd = job?.input.onEnd;
    end();
    show({ isWarning, problem, state: "failed" });
    onEnd?.({ isWarning, problem, state: "failed" });
  };

  const save = async (finished: Job, file: PictureFile): Promise<void> => {
    try {
      const picture = await savePicture(folder, finished.chrome.id, file);
      if (job === finished) {
        finished.input.onSaved?.(picture);
        end();
        show({ file, path: path.join(folder, picture), state: "done" });
        finished.input.onEnd?.({ state: "done" });
      }
    } catch (error) {
      if (job === finished) {
        fail(toProblem(error).problem);
      }
    }
  };

  const addPart = (current: Job, data: string): void => {
    if (!current.collector) {
      throw new Error("A part of a file came before the file was announced.");
    }
    current.collector.add(data);
    const [file] = current.collector.files() ?? [];
    if (file) {
      void save(current, file);
    }
  };

  const receive = (report: JobReport): void => {
    if (!job) {
      return;
    }
    switch (report.type) {
      case "filePart": {
        addPart(job, report.data);
        return;
      }
      case "flowProjectOpened": {
        job.input.target?.onOpened(report.path);
        return;
      }
      case "pictureFailed": {
        fail(report.problem, report.isWarning);
        return;
      }
      case "pictureFile": {
        job.collector = collectFiles([report.file]);
        show({ state: "working", step: "saving" });
        return;
      }
      case "pictureStep": {
        show({ state: "working", step: report.step });
        return;
      }
      case "chatAnswerPart":
      case "chatFailed":
      case "chatOpened":
      case "chatStep": {
        throw new Error(`Unexpected report: ${report.type}`);
      }
    }
  };

  const lose = (): void => {
    // A picture that arrived completely is only waiting for the disk.
    if (!job?.collector?.files()) {
      fail(INTERRUPTED);
    }
  };

  return {
    clear: () => {
      if (!job) {
        show({ state: "idle" });
      }
    },
    start: (input) => {
      if (state.state === "failed" && state.isWarning) {
        const problem = "Flow showed a warning. Look at it in Flow first, then continue here.";
        return { ok: false, problem };
      }
      const started = chrome.start({ onLost: lose, onReport: receive });
      if (!started.ok) {
        return started;
      }
      const { id, send } = started.job;
      const { references, request, target } = input;
      job = { chrome: started.job, input };
      show({ state: "working", step: "opening" });
      send({
        flowProject: target?.project,
        id,
        references: references.map(toFileInfo),
        request,
        type: "pictureStart",
      });
      for (const data of references.flatMap(splitFile)) {
        send({ data, id, type: "filePart" });
      }
      return { ok: true };
    },
    state: () => state,
    stop: () => {
      if (job) {
        const { id, send } = job.chrome;
        send({ id, type: "pictureStop" });
        const { onEnd } = job.input;
        end();
        show({ state: "idle" });
        onEnd?.({ state: "stopped" });
      }
    },
  };
};
