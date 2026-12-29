import { ipcMain } from "electron";
import { attempt } from "@packages/core/problem";
import type { VoiceRecorder } from "@packages/core/voice/recorder";
import { readRecording } from "@packages/core/voice/recording-files";
import { approveRecordings } from "@packages/core/voice/voice-parts";
import type { Database } from "@packages/db/database";
import { recordingNameSchema } from "@packages/db/recordings/recording-file";
import type { ServiceStore } from "@packages/services/settings";
import { speakScene, type Recording, type Scene } from "@packages/voice/speak-scene";
import {
  recordingApprovalSchema,
  recordInputSchema,
  sampleInputSchema,
  type RecorderState,
  type SampleResult,
} from "../../shared/voice";
import {
  APPROVE_RECORDING_CHANNEL,
  OPEN_RECORDING_CHANNEL,
  READ_RECORDER_CHANNEL,
  RECORD_VOICE_CHANNEL,
  RECORDER_STATE_CHANNEL,
  SPEAK_SAMPLE_CHANNEL,
  STOP_RECORDER_CHANNEL,
} from "../../shared/voice-channels";
import { sendToWindows } from "../send-to-windows";
import { chosenVoice } from "../services/service-settings";

type Speak = (
  scene: Scene,
  signal?: AbortSignal,
  onRecording?: (recording: Recording) => Promise<void>,
) => Promise<Recording[]>;

export const showRecorderState = (state: RecorderState): void => {
  sendToWindows(RECORDER_STATE_CHANNEL, state);
};

/** Speaks with the service that is chosen at the time of asking. */
export const createChosenSpeaker =
  (readServices: () => ServiceStore): Speak =>
  async (scene, signal, onRecording) => {
    const voice = chosenVoice(readServices());
    if (!voice.ok) {
      throw new Error(voice.problem);
    }
    return speakScene(voice.settings, scene, signal, onRecording);
  };

const speakSample = async (speak: Speak, input: unknown): Promise<SampleResult> => {
  const { text, voice } = sampleInputSchema.parse(input);
  const speaker = "sample";
  const [recording] = await speak({
    lines: [{ speaker, text }],
    voices: voice ? { [speaker]: voice } : {},
  });
  if (!recording) {
    throw new Error("The service sent no sound");
  }
  return { audio: new Uint8Array(recording.audio), mediaType: recording.mediaType, ok: true };
};

interface VoiceTools {
  db: Database;
  folder: string;
  recorder: VoiceRecorder;
  speak: Speak;
}

export const registerVoiceHandlers = ({ db, folder, recorder, speak }: VoiceTools): void => {
  ipcMain.handle(APPROVE_RECORDING_CHANNEL, (_event, input: unknown) =>
    attempt(() => {
      const { episodeId, language, recordings } = recordingApprovalSchema.parse(input);
      approveRecordings(db, episodeId, recordings, language);
      return { ok: true };
    }),
  );
  ipcMain.handle(OPEN_RECORDING_CHANNEL, (_event, name: unknown) =>
    attempt(async () => ({
      audio: await readRecording(folder, recordingNameSchema.parse(name)),
      ok: true,
    })),
  );
  ipcMain.handle(RECORD_VOICE_CHANNEL, (_event, input: unknown) =>
    attempt(() => {
      const { episodeId, key, language, mode } = recordInputSchema.parse(input);
      return recorder.record(episodeId, key, mode, language);
    }),
  );
  ipcMain.handle(SPEAK_SAMPLE_CHANNEL, (_event, input: unknown) =>
    attempt(() => speakSample(speak, input)),
  );
  ipcMain.handle(READ_RECORDER_CHANNEL, recorder.state);
  ipcMain.handle(STOP_RECORDER_CHANNEL, recorder.stop);
};
