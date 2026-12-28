import OpenAI from "openai";
import { geminiChatPathSchema } from "@packages/protocol/chat";
import type { JobOrder, JobReport } from "@packages/protocol/jobs";
import type { Peer } from "@packages/protocol/peer";
import { createChromeJobs, type ChromeJobs } from "../extension-link/chrome-jobs";
import { createWarningLock, type WarningLock } from "../warnings/warning-lock";
import { serveApi, type ApiDoor } from "./api-server";
import type { ConversationStore } from "./chat/conversations";

export const TOKEN = "0123456789abcdef0123456789abcdef";

export type ChatStart = Extract<JobOrder, { type: "chatStart" }>;

/** How far the extension gets by itself before it waits for the test. */
export type Pace = "answer" | "nothing" | "opening" | "preparing";

export interface FakeGemini {
  chrome: ChromeJobs;
  /** The job fails, with or without a warning of the site. */
  fail: (order: ChatStart, isWarning?: boolean) => void;
  /** The answer goes out, after the chat was named. */
  answer: (order: ChatStart, text?: string, chat?: string) => void;
  client: OpenAI;
  door: ApiDoor;
  extension: Peer<JobReport>;
  /** Every message that was to be typed into Gemini, oldest first. */
  messages: ChatStart[];
  pace: Pace;
  stopped: string[];
  url: string;
  warnings: WarningLock;
}

/** For tests: the server with an extension that answers as the test says. */
export const startFakeGemini = async (store?: ConversationStore): Promise<FakeGemini> => {
  const warnings = createWarningLock();
  const chrome = createChromeJobs(() => [], warnings);
  const messages: ChatStart[] = [];
  const stopped: string[] = [];
  let chats = 0;

  const extension = chrome.onConnected((order) => {
    if (order.type === "chatStop") {
      stopped.push(order.id);
      return;
    }
    if (order.type === "chatStart") {
      messages.push(order);
      setImmediate(() => {
        play(order);
      });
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

  const door = await serveApi({
    conversations: store,
    hostName: "The test",
    jobs: chrome.api,
    port: 0,
    token: TOKEN,
  });
  const url = `http://127.0.0.1:${door.port}/v1`;
  const fake: FakeGemini = {
    answer,
    chrome,
    client: new OpenAI({ apiKey: TOKEN, baseURL: url }),
    door,
    extension,
    fail,
    messages,
    pace: "answer",
    stopped,
    url,
    warnings,
  };
  return fake;
};
