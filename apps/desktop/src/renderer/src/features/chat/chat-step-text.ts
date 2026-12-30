import type { ChatStep } from "@packages/core/chat/chat-steps";

/** What a message does now, for the person who waits. */
export const CHAT_STEP_TEXT = {
  answering: "Gemini is writing the answer.",
  inLine: "Waiting in tabgate's line.",
  opening: "Opening Gemini in Chrome.",
  preparing: "Sending the message.",
} as const satisfies Record<ChatStep | "inLine", string>;
