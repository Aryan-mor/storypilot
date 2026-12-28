import OpenAI from "openai";
import { geminiChatPathSchema } from "@packages/protocol/chat";
import {
  collectFiles,
  splitFile,
  toFileInfo,
  type FileCollector,
  type PictureFile,
} from "@packages/protocol/files";
import { flowProjectPathSchema } from "@packages/protocol/flow-project";
import type { JobOrder, JobReport } from "@packages/protocol/jobs";
import type { Peer } from "@packages/protocol/peer";
import { createChromeJobs, type ChromeJobs } from "../extension-link/chrome-jobs";
import { createWarningLock, type WarningLock } from "../warnings/warning-lock";
import { serveApi, type ApiDoor } from "./api-server";
import type { ConversationStore } from "./chat/conversations";
import type { FlowProjectStore } from "./pictures/flow-project";

export const TOKEN = "0123456789abcdef0123456789abcdef";

export type ChatStart = Extract<JobOrder, { type: "chatStart" }>;

type PictureStart = Extract<JobOrder, { type: "pictureStart" }>;

/** A picture that was asked for, with the reference pictures that came along. */
export interface FakePicture {
  order: PictureStart;
  references: PictureFile[];
}

/** How far the extension gets by itself before it waits for the test. */
export type Pace = "answer" | "nothing" | "opening" | "preparing" | "pressing";

/** A PNG that is only its header, which is all that is read of it here. */
export const fakePng = (width = 768, height = 1376, mark = 0): PictureFile => {
  const bytes = new Uint8Array(33);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  view.setUint8(32, mark);
  return { bytes, mediaType: "image/png" };
};

export interface FakeExtension {
  chrome: ChromeJobs;
  /** The job fails, with or without a warning of the site. */
  fail: (order: ChatStart, isWarning?: boolean) => void;
  failPicture: (picture: FakePicture, isWarning?: boolean) => void;
  /** The picture goes out, after the Flow project was named. */
  make: (picture: FakePicture, file?: PictureFile) => void;
  /** The answer goes out, after the chat was named. */
  answer: (order: ChatStart, text?: string, chat?: string) => void;
  client: OpenAI;
  door: ApiDoor;
  extension: Peer<JobReport>;
  /** Every message that was to be typed into Gemini, oldest first. */
  messages: ChatStart[];
  /** Every picture that was to be made, oldest first. */
  pictures: FakePicture[];
  pace: Pace;
  stopped: string[];
  url: string;
  warnings: WarningLock;
}

/** For tests: the server with an extension that does what the test says. */
export const startFakeExtension = async (stores?: {
  conversations?: ConversationStore;
  flowProject?: FlowProjectStore;
}): Promise<FakeExtension> => {
  const warnings = createWarningLock();
  const chrome = createChromeJobs(() => [], warnings);
  const messages: ChatStart[] = [];
  const stopped: string[] = [];
  const pictures: FakePicture[] = [];
  const uploads = new Map<string, { collector: FileCollector; order: PictureStart }>();
  let chats = 0;

  const extension = chrome.onConnected((order) => {
    switch (order.type) {
      case "chatStart": {
        messages.push(order);
        setImmediate(() => {
          play(order);
        });
        return;
      }
      case "pictureStart": {
        uploads.set(order.id, { collector: collectFiles(order.references), order });
        receiveUpload(order.id);
        return;
      }
      case "filePart": {
        receiveUpload(order.id, order.data);
        return;
      }
      case "chatStop":
      case "pictureStop": {
        stopped.push(order.id);
      }
    }
  });

  const step = (id: string, name: "answering" | "opening" | "preparing"): void => {
    extension.receive({ id, step: name, type: "chatStep" });
  };

  const answer = ({ chat, id }: ChatStart, text?: string, opened?: string): void => {
    chats += chat ? 0 : 1;
    const path = geminiChatPathSchema.parse(opened ?? chat ?? `/app/chat${chats}`);
    extension.receive({ id, path, type: "chatOpened" });
    step(id, "answering");
    const answerText = text ?? `answer ${messages.length}`;
    extension.receive({ id, isLast: true, text: answerText, type: "chatAnswerPart" });
  };

  const fail = ({ id }: ChatStart, isWarning = false): void => {
    const problem = isWarning ? "Limit" : "No code block";
    extension.receive({ id, isWarning, problem, type: "chatFailed" });
  };

  const play = (order: ChatStart): void => {
    if (fake.pace === "nothing") {
      return;
    }
    step(order.id, "opening");
    if (fake.pace === "opening") {
      return;
    }
    step(order.id, "preparing");
    if (fake.pace === "answer") {
      answer(order);
    }
  };

  const receiveUpload = (id: string, data?: string): void => {
    const upload = uploads.get(id);
    if (data !== undefined) {
      upload?.collector.add(data);
    }
    const references = upload?.collector.files();
    if (upload && references) {
      uploads.delete(id);
      const picture = { order: upload.order, references };
      pictures.push(picture);
      setImmediate(() => {
        playPicture(picture);
      });
    }
  };

  const pictureStep = (
    id: string,
    name: "making" | "opening" | "preparing" | "waitingForPress",
  ): void => {
    extension.receive({ id, step: name, type: "pictureStep" });
  };

  const failPicture = ({ order: { id } }: FakePicture, isWarning = false): void => {
    const problem = isWarning ? "Unusual activity" : "No picture";
    extension.receive({ id, isWarning, problem, type: "pictureFailed" });
  };

  const make = ({ order }: FakePicture, file = fakePng(768, 1376, pictures.length)): void => {
    const { flowProject, id } = order;
    const made = flowProject === "new" ? "/project/made" : flowProject;
    extension.receive({ id, path: flowProjectPathSchema.parse(made), type: "flowProjectOpened" });
    pictureStep(id, "making");
    extension.receive({ file: toFileInfo(file), id, type: "pictureFile" });
    for (const data of splitFile(file)) {
      extension.receive({ data, id, type: "filePart" });
    }
  };

  const playPicture = (picture: FakePicture): void => {
    const { id } = picture.order;
    if (fake.pace === "nothing") {
      return;
    }
    pictureStep(id, "opening");
    if (fake.pace === "opening") {
      return;
    }
    pictureStep(id, "preparing");
    if (fake.pace === "pressing") {
      pictureStep(id, "waitingForPress");
    }
    if (fake.pace === "answer") {
      make(picture);
    }
  };

  const door = await serveApi({
    conversations: stores?.conversations,
    flowProject: stores?.flowProject,
    hostName: "The test",
    jobs: chrome.api,
    port: 0,
    token: TOKEN,
  });
  const url = `http://127.0.0.1:${door.port}/v1`;
  const fake: FakeExtension = {
    answer,
    chrome,
    client: new OpenAI({ apiKey: TOKEN, baseURL: url }),
    door,
    extension,
    fail,
    failPicture,
    make,
    messages,
    pace: "answer",
    pictures,
    stopped,
    url,
    warnings,
  };
  return fake;
};
