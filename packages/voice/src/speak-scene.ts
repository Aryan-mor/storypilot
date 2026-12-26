import type { GoogleSpeechModelOptions } from "@ai-sdk/google";
import { generateSpeech, type SpeechModel } from "ai";
import { groupBySpeakers, MAX_CONVERSATION_SPEAKERS, type Line } from "./scene";
import type { VoiceSettings } from "./settings";
import { createSpeechModel } from "./speech-model";

/** Google models that speak a whole conversation in one request, which saves daily requests. */
const CONVERSATION_MODELS: readonly string[] = [
  "gemini-3.8-flash-tts",
  "gemini-3.8-flash-lite-tts",
];

export interface Scene {
  /** A language tag such as `fa-IR`. Without it, the service detects the language from the text. */
  language?: string | undefined;
  /** One request for each line, also for a model that speaks conversations. */
  lineByLine?: boolean;
  lines: readonly Line[];
  /** The voice of each speaker. Others use the voice from the settings. */
  voices?: Readonly<Record<string, string>>;
}

export interface Recording {
  audio: Uint8Array;
  lines: readonly Line[];
  mediaType: string;
}

const speaksConversations = ({ modelId, service }: VoiceSettings): boolean =>
  (service === "google" || service === "vertex") && CONVERSATION_MODELS.includes(modelId);

/** OpenRouter returns Gemini speech only as WAV or raw samples, and most other models as MP3. */
const outputFormat = ({ modelId, service }: VoiceSettings): string =>
  service === "google" || service === "vertex" || modelId.includes("gemini") ? "wav" : "mp3";

const conversationOptions = (
  lines: readonly Line[],
  voiceOf: (speaker: string) => string,
): GoogleSpeechModelOptions => {
  const speakers = [...new Set(lines.map(({ speaker }) => speaker))];
  // Google takes names and a voice for each speaker only when there are two.
  if (speakers.length === 1) {
    return { turns: lines.map(({ style, text }) => ({ speechMetadata: { style }, text })) };
  }
  const label = (speaker: string): string => `Speaker${String(speakers.indexOf(speaker) + 1)}`;
  return {
    multiSpeakerVoiceConfig: {
      speakerVoiceConfigs: speakers.map((speaker) => ({
        speaker: label(speaker),
        voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceOf(speaker) } },
      })),
    },
    turns: lines.map(({ speaker, style, text }) => ({
      speechMetadata: { speaker: label(speaker), style },
      text,
    })),
  };
};

/**
 * Speaks a scene in as few requests as the chosen service allows, in the order of its lines.
 * `onRecording` gets each file as soon as it arrives, so a later failure does not lose it.
 */
export const speakScene = async (
  settings: VoiceSettings,
  { language, lineByLine = false, lines, voices = {} }: Scene,
  abortSignal?: AbortSignal,
  onRecording?: (recording: Recording) => Promise<void>,
): Promise<Recording[]> => {
  const model: SpeechModel = createSpeechModel(settings);
  const voiceOf = (speaker: string): string => voices[speaker] ?? settings.voice;
  const common = {
    abortSignal,
    language,
    // Each try can cost money, so only the user starts another one.
    maxRetries: 0,
    model,
    outputFormat: outputFormat(settings),
  };

  const speakLine = async (line: Line): Promise<Recording> => {
    const { audio } = await generateSpeech({
      ...common,
      instructions: line.style,
      text: line.text,
      voice: voiceOf(line.speaker),
    });
    return { audio: audio.uint8Array, lines: [line], mediaType: audio.mediaType };
  };

  const speakTogether = async (first: Line, group: readonly Line[]): Promise<Recording> => {
    const options = conversationOptions(group, voiceOf);
    const { audio } = await generateSpeech({
      ...common,
      providerOptions: { google: options },
      text: "",
      voice: voiceOf(first.speaker),
    });
    return { audio: audio.uint8Array, lines: group, mediaType: audio.mediaType };
  };

  const groups =
    !lineByLine && speaksConversations(settings)
      ? groupBySpeakers(lines, MAX_CONVERSATION_SPEAKERS)
      : lines.map((line) => [line]);

  const recordings: Recording[] = [];
  for (const group of groups) {
    const [first, ...others] = group;
    if (first) {
      const recording =
        others.length > 0 ? await speakTogether(first, group) : await speakLine(first);
      await onRecording?.(recording);
      recordings.push(recording);
    }
  }
  return recordings;
};
