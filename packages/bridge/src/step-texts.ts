import type { ChatStep } from "@packages/protocol/chat-steps";
import type { PictureStep } from "@packages/protocol/picture-options";
import type { JobProgress } from "./api/run";

/** What a job does now, for the person who waits. Plain constants, so that a UI can use them. */
export const CHAT_STEP_TEXT = {
  answering: "Gemini is writing the answer.",
  inLine: "Waiting for another request in Chrome to finish.",
  opening: "Opening Gemini in Chrome.",
  preparing: "Sending the message.",
} as const satisfies Record<ChatStep | "inLine", string>;

export const PICTURE_STEP_TEXT = {
  inLine: "Waiting for another request in Chrome to finish.",
  making: "Making the picture.",
  opening: "Opening Flow in Chrome.",
  preparing: "Filling in the prompt, the pictures and the settings.",
  saving: "Saving the picture.",
  waitingForPress: "Ready. Press the arrow button in Flow to make the picture.",
  waitingForRetry: "No picture came. Press Retry on it in Flow, or stop here.",
} as const satisfies Record<PictureStep | "inLine", string>;

export const progressText = (progress: JobProgress): string =>
  progress.kind === "message" ? CHAT_STEP_TEXT[progress.step] : PICTURE_STEP_TEXT[progress.step];
