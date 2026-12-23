import { ipcMain } from "electron";
import { toProblem } from "@packages/core/problem";
import { speakScene } from "@packages/voice/speak-scene";
import {
  sampleTextSchema,
  voiceInputSchema,
  type SampleResult,
  type SaveVoiceResult,
  type VoiceDetails,
} from "../../shared/voice";
import {
  READ_VOICE_CHANNEL,
  REMOVE_VOICE_CHANNEL,
  SAVE_VOICE_CHANNEL,
  SPEAK_SAMPLE_CHANNEL,
} from "../../shared/voice-channels";
import { checkVoiceInput, toVoiceDetails } from "./voice-input";
import { voiceStore } from "./voice-store";

const failure = (problem: string) => toProblem(new Error(problem));

const readDetails = async (): Promise<undefined | VoiceDetails> => {
  const settings = await voiceStore.read();
  return settings && toVoiceDetails(settings);
};

const save = async (input: unknown): Promise<SaveVoiceResult> => {
  const checked = checkVoiceInput(voiceInputSchema.parse(input), await voiceStore.read());
  if (!checked.success) {
    return toProblem(checked.error);
  }
  try {
    await voiceStore.write(checked.data);
    return { ok: true };
  } catch (error) {
    return toProblem(error);
  }
};

const speakSample = async (text: unknown): Promise<SampleResult> => {
  const sample = sampleTextSchema.parse(text);
  const settings = await voiceStore.read();
  if (!settings) {
    return failure("Save the voice service first");
  }
  try {
    const [recording] = await speakScene(settings, { lines: [{ speaker: "", text: sample }] });
    return recording
      ? { audio: new Uint8Array(recording.audio), mediaType: recording.mediaType, ok: true }
      : failure("The service sent no sound");
  } catch (error) {
    return toProblem(error);
  }
};

export const registerVoiceHandlers = (): void => {
  ipcMain.handle(READ_VOICE_CHANNEL, readDetails);
  ipcMain.handle(REMOVE_VOICE_CHANNEL, voiceStore.remove);
  ipcMain.handle(SAVE_VOICE_CHANNEL, (_event, input: unknown) => save(input));
  ipcMain.handle(SPEAK_SAMPLE_CHANNEL, (_event, text: unknown) => speakSample(text));
};
