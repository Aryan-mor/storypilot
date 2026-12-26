import type { VoicePart } from "./voice-parts";

/** Approved, and its lines can be told apart in the video. */
export const isPartReady = ({ recording }: Pick<VoicePart, "recording">): boolean =>
  recording !== null && recording.approvedAt !== null && !recording.isUnclear;
