import {
  collectFiles,
  splitFile,
  toFileInfo,
  type FileCollector,
  type PictureFile,
} from "@packages/protocol/files";
import type { FlowProjectChoice, FlowProjectPath } from "@packages/protocol/flow-project";
import type { JobReport } from "@packages/protocol/jobs";
import type { PictureStep } from "@packages/protocol/picture-options";
import type { PictureRequest } from "@packages/protocol/pictures";
import type { ChromeJob, JobDoor, Refusal, RefusalReason } from "../extension-link/chrome-jobs";
import { toProblem, type Problem } from "../problem";

const INTERRUPTED =
  "The connection to Chrome was lost. Look in Flow before you try again, because the picture may be there.";

export interface FlowPicture {
  /**
   * Asked when it is the job's turn, because a job before it can have made the project. Without
   * one, Flow makes the picture in the extension's own test project.
   */
  flowProject: () => FlowProjectChoice | undefined;
  references: readonly PictureFile[];
  request: PictureRequest;
}

export interface FlowHooks {
  /** With a reason, the job never started, so nothing was sent. */
  onFailed: (problem: string, isWarning?: boolean, reason?: RefusalReason) => void;
  onFile: (file: PictureFile) => void;
  /** Runs with the project that Flow really opened. */
  onOpened: (path: FlowProjectPath) => void;
  onStep: (step: PictureStep) => void;
}

/**
 * Has Google Flow make one picture through the Chrome extension. The job can have to wait for its
 * turn. It ends as soon as the picture or a failure arrived, before the hook runs. Never runs a
 * hook before it returns.
 */
export const startFlowJob = (
  chrome: JobDoor,
  { flowProject, references, request }: FlowPicture,
  hooks: FlowHooks,
): Problem | Refusal | { ok: true; step: PictureStep | "inLine"; stop: () => void } => {
  let collector: FileCollector | undefined;
  let end = (): void => undefined;

  const fail = (problem: string, isWarning = false): void => {
    end();
    hooks.onFailed(problem, isWarning);
  };

  const addPart = (data: string): void => {
    if (!collector) {
      throw new Error("A part of a file came before the file was announced.");
    }
    collector.add(data);
    const [file] = collector.files() ?? [];
    if (file) {
      end();
      hooks.onFile(file);
    }
  };

  const receive = (report: JobReport): void => {
    switch (report.type) {
      case "filePart": {
        addPart(report.data);
        return;
      }
      case "flowProjectOpened": {
        hooks.onOpened(report.path);
        return;
      }
      case "pictureFailed": {
        fail(report.problem, report.isWarning);
        return;
      }
      case "pictureFile": {
        collector = collectFiles([report.file]);
        hooks.onStep("saving");
        return;
      }
      case "pictureStep": {
        hooks.onStep(report.step);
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

  const order = ({ id, send }: ChromeJob): Problem | undefined => {
    try {
      send({
        flowProject: flowProject(),
        id,
        references: references.map(toFileInfo),
        request,
        type: "pictureStart",
      });
      for (const data of references.flatMap(splitFile)) {
        send({ data, id, type: "filePart" });
      }
      return undefined;
    } catch (error) {
      // Nothing else can end this job, and it would block Chrome until the app restarts.
      end();
      return toProblem(error);
    }
  };

  const started = chrome.start(
    {
      onLost: () => {
        fail(INTERRUPTED);
      },
      onReport: receive,
    },
    {
      onRefused: (problem, reason) => {
        end();
        hooks.onFailed(problem, reason === "warning", reason);
      },
      onTurn: (job) => {
        hooks.onStep("opening");
        const failed = order(job);
        if (failed) {
          hooks.onFailed(failed.problem);
        }
      },
      site: "flow",
    },
  );
  if (!started.ok) {
    return started;
  }
  const { isWaiting, job } = started;
  end = job.end;
  const failed = isWaiting ? undefined : order(job);
  if (failed) {
    return failed;
  }
  return {
    ok: true,
    step: isWaiting ? "inLine" : "opening",
    stop: () => {
      job.send({ id: job.id, type: "pictureStop" });
      job.end();
    },
  };
};
