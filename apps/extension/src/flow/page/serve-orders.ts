import {
  collectFiles,
  splitFile,
  toFileInfo,
  type FileCollector,
  type PictureFile,
} from "@packages/protocol/files";
import { MAX_PROBLEM_LENGTH } from "@packages/protocol/limits";
import type { PictureStep } from "@packages/protocol/picture-options";
import { pictureOrderSchema, type PictureOrder } from "@packages/protocol/pictures";
import type { FlowPageMessage } from "../flow-messages";
import { openBanner } from "./banner";
import { FlowProblem } from "./flow-problem";
import { makePicture } from "./make-picture";
import { openProject } from "./open-project";

type StartOrder = Extract<PictureOrder, { type: "pictureStart" }>;

/** Makes the one picture that this connection is for. Closing the connection stops the work. */
export const serveOrders = (port: chrome.runtime.Port): void => {
  const stop = new AbortController();
  let order: StartOrder | undefined;
  let collector: FileCollector | undefined;

  const send = (message: FlowPageMessage): void => {
    if (!stop.signal.aborted) {
      port.postMessage(message);
    }
  };

  const fail = (id: string, error: unknown): void => {
    const problem = error instanceof Error ? error.message : String(error);
    send({
      id,
      isWarning: error instanceof FlowProblem && error.isWarning,
      problem: problem.slice(0, MAX_PROBLEM_LENGTH),
      type: "pictureFailed",
    });
  };

  const open = async (): Promise<void> => {
    try {
      const path = await openProject(stop.signal);
      send({ path, type: "projectOpened" });
    } catch (error) {
      send({ type: "projectMissing" });
      throw error;
    }
  };

  const work = async ({ id, request }: StartOrder, references: PictureFile[]): Promise<void> => {
    const banner = openBanner(() => {
      fail(id, new FlowProblem("You stopped it in Flow."));
      stop.abort();
    });
    const onStep = (step: PictureStep): void => {
      banner.show(step);
      send({ id, step, type: "pictureStep" });
    };
    try {
      onStep("opening");
      await open();
      const file = await makePicture({ onStep, references, request, signal: stop.signal });
      send({ file: toFileInfo(file), id, type: "pictureFile" });
      for (const data of splitFile(file)) {
        send({ data, id, type: "filePart" });
      }
    } catch (error) {
      fail(id, error);
    } finally {
      stop.abort();
      banner.remove();
    }
  };

  const receive = (message: PictureOrder): void => {
    switch (message.type) {
      case "filePart": {
        collector?.add(message.data);
        break;
      }
      case "pictureStart": {
        order = message;
        collector = collectFiles(message.references);
        break;
      }
      case "pictureStop": {
        stop.abort();
        return;
      }
    }
    const references = collector?.files();
    if (order && references) {
      void work(order, references);
    }
  };

  port.onMessage.addListener((raw: unknown) => {
    receive(pictureOrderSchema.parse(raw));
  });
  port.onDisconnect.addListener(() => {
    stop.abort();
  });
  send({ type: "ready" });
};
