import type { FlowProjectChoice, FlowProjectPath } from "@packages/protocol/flow-project";
import type { OnConnected } from "@packages/protocol/peer";
import type { PictureOrder, PictureReport } from "@packages/protocol/pictures";
import { connectToPage } from "./connect-to-page";
import { flowPageMessageSchema, type FlowPageMessage } from "./flow-messages";
import { flowUrl, forgetTestProject, saveTestProject } from "./flow-project";
import { openFlowTab, showTab } from "./flow-tab";

const TAB_CLOSED =
  "The Flow tab was closed or left Flow. Look in Flow before you try again, because the picture may be there.";

type StartOrder = Extract<PictureOrder, { type: "pictureStart" }>;
type Send = (report: PictureReport) => void;

interface Job {
  /** The project that the app chose. Empty for a test picture. */
  flowProject: FlowProjectChoice | undefined;
  id: string;
  /** Orders that came before the page was ready. */
  orders: PictureOrder[];
  port?: chrome.runtime.Port;
  stop: AbortController;
}

const isLastReport = (report: PictureReport, bytesLeft: number): boolean =>
  report.type === "pictureFailed" || (report.type === "filePart" && bytesLeft === 0);

/** Opens Flow for each picture and carries the messages between the app and the page. */
export const connectFlowDesk: OnConnected<PictureOrder, PictureReport> = (send: Send) => {
  let job: Job | undefined;

  const end = (): void => {
    job?.stop.abort();
    job?.port?.disconnect();
    job = undefined;
  };

  const fail = (failed: Job, problem: string): void => {
    if (job === failed) {
      send({ id: failed.id, isWarning: false, problem, type: "pictureFailed" });
      end();
    }
  };

  const follow = (current: Job, port: chrome.runtime.Port, tabId: number): void => {
    let bytesLeft = 0;

    const report = (message: PictureReport): void => {
      if (message.type === "pictureFile") {
        bytesLeft = message.file.bytes;
      } else if (message.type === "filePart") {
        bytesLeft -= atob(message.data).length;
      } else if (message.type === "pictureStep" && message.step === "waitingForPress") {
        void showTab(tabId);
      }
      send(message);
      if (isLastReport(message, bytesLeft)) {
        end();
      }
    };

    const rememberProject = (path: FlowProjectPath): void => {
      if (current.flowProject === undefined) {
        void saveTestProject(path);
      } else {
        send({ id: current.id, path, type: "flowProjectOpened" });
      }
    };

    const receive = (message: FlowPageMessage): void => {
      switch (message.type) {
        case "projectMissing": {
          // The app keeps the project of a story, because a slow page looks the same as a missing one.
          if (current.flowProject === undefined) {
            void forgetTestProject();
          }
          return;
        }
        case "projectOpened": {
          rememberProject(message.path);
          return;
        }
        case "ready": {
          return;
        }
        case "filePart":
        case "flowProjectOpened":
        case "pictureFailed":
        case "pictureFile":
        case "pictureStep": {
          report(message);
        }
      }
    };

    port.onMessage.addListener((raw: unknown) => {
      if (job === current) {
        receive(flowPageMessageSchema.parse(raw));
      }
    });
    port.onDisconnect.addListener(() => {
      fail(current, TAB_CLOSED);
    });
  };

  const open = async (current: Job): Promise<void> => {
    try {
      const tabId = await openFlowTab(await flowUrl(current.flowProject));
      const port = await connectToPage(tabId, current.stop.signal);
      if (job !== current) {
        port.disconnect();
        return;
      }
      follow(current, port, tabId);
      current.port = port;
      for (const order of current.orders.splice(0)) {
        port.postMessage(order);
      }
    } catch (error) {
      fail(current, error instanceof Error ? error.message : String(error));
    }
  };

  const start = (order: StartOrder): void => {
    end();
    const { flowProject, id } = order;
    job = { flowProject, id, orders: [order], stop: new AbortController() };
    void open(job);
  };

  const receive = (order: PictureOrder): void => {
    if (order.type === "pictureStart") {
      start(order);
    } else if (job?.id !== order.id) {
      // It belongs to a picture that already ended.
    } else if (order.type === "pictureStop") {
      end();
    } else if (job.port) {
      job.port.postMessage(order);
    } else {
      job.orders.push(order);
    }
  };

  return { closed: end, receive };
};
