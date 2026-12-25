import type { FlowProjectPath } from "@packages/protocol/flow-project";
import type { OnConnected } from "@packages/protocol/peer";
import type { PictureOrder, PictureReport } from "@packages/protocol/pictures";
import { createSiteDesk } from "../desk/site-desk";
import { showTab } from "../tabs/work-tab";
import { FLOW_PORT, flowPageMessageSchema, type FlowPageMessage } from "./flow-messages";
import { flowPath, forgetTestProject, saveTestProject } from "./flow-project";

const SITE = { key: "flowTabId", origin: "https://flow.google.com" } as const;

const TEXTS = {
  notOpened: "Flow did not open. Sign in to Flow in the StoryPilot tab of Chrome, then try again.",
  tabClosed:
    "The Flow tab was closed or left Flow. Look in Flow before you try again, because the picture may be there.",
} as const;

type StartOrder = Extract<PictureOrder, { type: "pictureStart" }>;

const isStart = (order: PictureOrder): order is StartOrder => order.type === "pictureStart";

const isLastReport = (report: PictureReport, bytesLeft: number): boolean =>
  report.type === "pictureFailed" || (report.type === "filePart" && bytesLeft === 0);

/** Opens Flow for each picture and carries the messages between the app and the page. */
export const connectFlowDesk: OnConnected<PictureOrder, PictureReport> = (send) =>
  createSiteDesk<PictureOrder, StartOrder>({
    follow: ({ end, order: { flowProject, id }, tabId }) => {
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
          end(message.type === "pictureFailed" ? "failed" : "done");
        }
      };

      const rememberProject = (path: FlowProjectPath): void => {
        if (flowProject === undefined) {
          void saveTestProject(path);
        } else {
          send({ id, path, type: "flowProjectOpened" });
        }
      };

      const receive = (message: FlowPageMessage): void => {
        switch (message.type) {
          case "projectMissing": {
            // The app keeps the project of a story, because a slow page looks the same as a missing one.
            if (flowProject === undefined) {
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

      return (rawMessage) => {
        receive(flowPageMessageSchema.parse(rawMessage));
      };
    },
    isStart,
    isStop: ({ type }) => type === "pictureStop",
    onFailed: (id, problem) => {
      send({ id, isWarning: false, problem, type: "pictureFailed" });
    },
    pathOf: ({ flowProject }) => flowPath(flowProject),
    portName: FLOW_PORT,
    site: SITE,
    texts: TEXTS,
  });
