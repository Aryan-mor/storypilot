import {
  collectFiles,
  splitFile,
  toFileInfo,
  type FileCollector,
  type PictureFile,
} from "@packages/protocol/files";
import type { PictureStep } from "@packages/protocol/picture-options";
import { pictureOrderSchema, type PictureOrder } from "@packages/protocol/pictures";
import { checkAccount } from "../../page/account";
import { readNoticeWarning } from "../../page/notice-warning";
import { createPageJob } from "../../page/page-job";
import type { FlowPageMessage } from "../flow-messages";
import { makePicture } from "./make-picture";
import { openProject } from "./open-project";
import { SELECTORS } from "./selectors";

type StartOrder = Extract<PictureOrder, { type: "pictureStart" }>;

const BANNER_TEXTS = {
  making: "Flow is making the picture. Leave this tab open.",
  opening: "StoryPilot is opening its project.",
  preparing: "StoryPilot is preparing the picture. Please do not type here.",
  saving: "StoryPilot is saving the picture.",
  waitingForPress: "StoryPilot could not press the arrow button. Please press it yourself.",
  waitingForRetry:
    "No picture came, and StoryPilot could not press Retry. Press Retry on it, or Stop.",
} as const satisfies Record<PictureStep, string>;

/** Makes the one picture that this connection is for. Closing the connection stops the work. */
export const serveOrders = (port: chrome.runtime.Port): void => {
  let order: StartOrder | undefined;
  let collector: FileCollector | undefined;

  const job = createPageJob<PictureStep, FlowPageMessage>({
    bannerTexts: BANNER_TEXTS,
    port,
    readWarning: () => readNoticeWarning("Flow", SELECTORS.notice),
    toFailed: (failure) => ({ ...failure, type: "pictureFailed" }),
    toStep: (id, step) => ({ id, step, type: "pictureStep" }),
  });

  const work = (
    { accounts = [], id, request }: StartOrder,
    references: PictureFile[],
  ): Promise<void> =>
    job.run(id, async ({ commit, onStep, send, signal }) => {
      onStep("opening");
      // Before the project, because a new one must not appear in an account that is not allowed.
      await checkAccount("Flow", accounts, signal);
      try {
        send({ path: await openProject(signal), type: "projectOpened" });
      } catch (error) {
        send({ type: "projectMissing" });
        throw error;
      }
      const file = await makePicture({ commit, onStep, references, request, signal });
      send({ file: toFileInfo(file), id, type: "pictureFile" });
      for (const data of splitFile(file)) {
        send({ data, id, type: "filePart" });
      }
    });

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
        job.stop();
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
  port.postMessage({ type: "ready" } satisfies FlowPageMessage);
};
