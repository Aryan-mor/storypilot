import { ipcMain } from "electron";
import { toProblem } from "@packages/core/problem";
import type { ServiceStore } from "@packages/services/settings";
import { speakScene } from "@packages/voice/speak-scene";
import { sampleTextSchema, type SampleResult } from "../../shared/voice";
import { SPEAK_SAMPLE_CHANNEL } from "../../shared/voice-channels";
import { chosenVoice } from "../services/service-settings";

const speakSample = async (store: ServiceStore, text: unknown): Promise<SampleResult> => {
  const sample = sampleTextSchema.parse(text);
  const voice = chosenVoice(store);
  if (!voice.ok) {
    return voice;
  }
  try {
    const [recording] = await speakScene(voice.settings, {
      lines: [{ speaker: "", text: sample }],
    });
    return recording
      ? { audio: new Uint8Array(recording.audio), mediaType: recording.mediaType, ok: true }
      : toProblem(new Error("The service sent no sound"));
  } catch (error) {
    return toProblem(error);
  }
};

export const registerVoiceHandlers = (readServices: () => ServiceStore): void => {
  ipcMain.handle(SPEAK_SAMPLE_CHANNEL, (_event, text: unknown) =>
    speakSample(readServices(), text),
  );
};
