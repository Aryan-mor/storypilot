import type { Language } from "../episodes/languages";

/**
 * Who speaks when a character is seen speaking in a video: the video model itself, or the recording
 * of the line, which the lips then follow.
 */
export const SPEECH_MODES = ["model", "recording"] as const;
export type SpeechMode = (typeof SPEECH_MODES)[number];

/** The languages that the video model speaks well by itself. */
const MODEL_LANGUAGES: readonly Language[] = ["en"];

export const defaultSpeechMode = (language: Language): SpeechMode =>
  MODEL_LANGUAGES.includes(language) ? "model" : "recording";
