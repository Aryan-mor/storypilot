import { collectFiles, splitFile, toFileInfo, type FileCollector } from "@packages/protocol/files";
import type { JobReport } from "@packages/protocol/jobs";
import type { ChromeJobs } from "../extension-link/chrome-jobs";
import { toProblem } from "../problem";
import type { PictureSource } from "./picture-source";

const INTERRUPTED =
  "The connection to Chrome was lost. Look in Flow before you try again, because the picture may be there.";

/**
 * Has Google Flow make the picture, through the Chrome extension. The Chrome job ends as soon as
 * the picture or a failure arrived, before the hook runs.
 */
export const createFlowSource = (chrome: ChromeJobs): PictureSource => ({
  start: ({ references, request, target }, hooks) => {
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
          target?.onOpened(report.path);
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

    const started = chrome.start({
      onLost: () => {
        fail(INTERRUPTED);
      },
      onReport: receive,
    });
    if (!started.ok) {
      return started;
    }
    const { id, send } = started.job;
    end = started.job.end;
    try {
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
    } catch (error) {
      // Nothing else can end this job, and it would block Chrome until the app restarts.
      end();
      return toProblem(error);
    }
    return {
      ok: true,
      step: "opening",
      stop: () => {
        send({ id, type: "pictureStop" });
        end();
      },
    };
  },
});
