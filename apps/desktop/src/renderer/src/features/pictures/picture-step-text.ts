import type { PictureStep } from "@packages/pictures/picture-options";

/** What a picture does now, for the person who waits. */
export const PICTURE_STEP_TEXT = {
  inLine: "Waiting for another request in Chrome to finish.",
  making: "Making the picture.",
  opening: "Opening Flow in Chrome.",
  preparing: "Filling in the prompt, the pictures and the settings.",
  saving: "Saving the picture.",
  waitingForPress: "Ready. Press the arrow button in Flow to make the picture.",
  waitingForRetry: "No picture came. Press Retry on it in Flow, or stop here.",
} as const satisfies Record<PictureStep | "inLine", string>;
