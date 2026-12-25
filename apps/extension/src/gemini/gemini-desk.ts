import type { ChatOrder, ChatReport } from "@packages/protocol/chat";
import type { OnConnected } from "@packages/protocol/peer";
import { createSiteDesk } from "../desk/site-desk";
import { GEMINI_PORT, geminiPageMessageSchema, NEW_CHAT_PATH } from "./gemini-messages";

const SITE = { key: "geminiTabId", origin: "https://gemini.google.com" } as const;

const TEXTS = {
  notOpened:
    "Gemini did not open. Sign in to Gemini in the StoryPilot tab of Chrome, then try again.",
  tabClosed:
    "The Gemini tab was closed or left Gemini. Look in Gemini before you try again, because the answer may be there.",
} as const;

type StartOrder = Extract<ChatOrder, { type: "chatStart" }>;

const isStart = (order: ChatOrder): order is StartOrder => order.type === "chatStart";

const isLastReport = (report: ChatReport): boolean =>
  report.type === "chatFailed" || (report.type === "chatAnswerPart" && report.isLast);

/** Opens Gemini for each message and carries the answer to the app. */
export const connectGeminiDesk: OnConnected<ChatOrder, ChatReport> = (send) =>
  createSiteDesk<ChatOrder, StartOrder>({
    follow:
      ({ end }) =>
      (rawMessage) => {
        const message = geminiPageMessageSchema.parse(rawMessage);
        if (message.type === "ready") {
          return;
        }
        send(message);
        if (isLastReport(message)) {
          end(message.type === "chatFailed" ? "failed" : "done");
        }
      },
    isStart,
    isStop: ({ type }) => type === "chatStop",
    onFailed: (id, problem) => {
      send({ id, isWarning: false, problem, type: "chatFailed" });
    },
    pathOf: ({ chat }) => Promise.resolve(chat ?? NEW_CHAT_PATH),
    portName: GEMINI_PORT,
    site: SITE,
    texts: TEXTS,
  });
