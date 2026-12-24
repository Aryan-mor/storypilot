import { randomUUID } from "node:crypto";
import path from "node:path";
import type { PictureName } from "@packages/db/pictures/picture-name";
import {
  collectFiles,
  splitFile,
  toFileInfo,
  type FileCollector,
  type PictureFile,
} from "@packages/protocol/files";
import type { OnConnected } from "@packages/protocol/peer";
import type { PictureStep } from "@packages/protocol/picture-options";
import type { PictureOrder, PictureReport, PictureRequest } from "@packages/protocol/pictures";
import { toProblem, type Problem } from "../problem";
import type { FlowTarget } from "../stories/flow-target";
import { savePicture } from "./picture-files";

export type PictureState =
  | { file: PictureFile; path: string; state: "done" }
  | { isWarning: boolean; problem: string; state: "failed" }
  | { state: "idle" }
  | { state: "working"; step: PictureStep };

interface PictureMakerOptions {
  folder: string;
  onChange: (state: PictureState) => void;
}

interface PictureOrderInput {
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
  onConnected: OnConnected<PictureReport, PictureOrder>;
  start: (input: PictureOrderInput) => Problem | { ok: true };
  state: () => PictureState;
  stop: () => void;
}

type Send = (message: PictureOrder) => void;

interface Job {
  collector?: FileCollector;
  id: string;
  input: PictureOrderInput;
  send: Send;
}

const INTERRUPTED =
  "The connection to Chrome was lost. Look in Flow before you try again, because the picture may be there.";

/** Has one picture made in Flow at a time. It never starts one again by itself. */
export const createPictureMaker = ({ folder, onChange }: PictureMakerOptions): PictureMaker => {
  let state: PictureState = { state: "idle" };
  let connected: Send | undefined;
  let job: Job | undefined;

  const show = (next: PictureState): void => {
    state = next;
    onChange(next);
  };

  const fail = (problem: string, isWarning = false): void => {
    job = undefined;
    show({ isWarning, problem, state: "failed" });
  };

  const save = async (finished: Job, file: PictureFile): Promise<void> => {
    try {
      const picture = await savePicture(folder, finished.id, file);
      if (job === finished) {
        finished.input.onSaved?.(picture);
        job = undefined;
        show({ file, path: path.join(folder, picture), state: "done" });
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

  const receive = (report: PictureReport): void => {
    if (job?.id !== report.id) {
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
      }
    }
  };

  const refusal = (): string | undefined => {
    if (job) {
      return "A picture is already being made.";
    }
    if (state.state === "failed" && state.isWarning) {
      return "Flow showed a warning. Look at it in Flow first, then continue here.";
    }
    return undefined;
  };

  return {
    clear: () => {
      if (!job) {
        show({ state: "idle" });
      }
    },
    onConnected: (send) => {
      connected = send;
      return {
        closed: () => {
          if (connected === send) {
            connected = undefined;
          }
          // A picture that arrived completely is only waiting for the disk.
          if (job?.send === send && !job.collector?.files()) {
            fail(INTERRUPTED);
          }
        },
        receive,
      };
    },
    start: (input) => {
      const problem = refusal();
      if (problem !== undefined) {
        return { ok: false, problem };
      }
      if (!connected) {
        return { ok: false, problem: "Connect the Chrome extension first." };
      }
      const { references, request, target } = input;
      const id = randomUUID();
      job = { id, input, send: connected };
      show({ state: "working", step: "opening" });
      connected({
        flowProject: target?.project,
        id,
        references: references.map(toFileInfo),
        request,
        type: "pictureStart",
      });
      for (const data of references.flatMap(splitFile)) {
        connected({ data, id, type: "filePart" });
      }
      return { ok: true };
    },
    state: () => state,
    stop: () => {
      if (job) {
        job.send({ id: job.id, type: "pictureStop" });
        job = undefined;
        show({ state: "idle" });
      }
    },
  };
};
