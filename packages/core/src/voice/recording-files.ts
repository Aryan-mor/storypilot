import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  recordingNameSchema,
  type RecordingFile,
  type RecordingId,
  type RecordingName,
} from "@packages/db/recordings/recording-file";
import type { Recording } from "@packages/voice/speak-scene";

const EXTENSIONS: Partial<Record<string, string>> = { "audio/mpeg": "mp3", "audio/wav": "wav" };
/** For any other sound, which was paid for too. Players look at the content, not at the name. */
const OTHER_EXTENSION = "audio";

export const saveRecording = async (
  folder: string,
  id: RecordingId,
  recordings: readonly Recording[],
): Promise<RecordingFile[]> => {
  await mkdir(folder, { recursive: true });
  return Promise.all(
    recordings.map(async ({ audio, lines, mediaType }, index) => {
      const extension = EXTENSIONS[mediaType] ?? OTHER_EXTENSION;
      const name = recordingNameSchema.parse(`${id}-${index + 1}.${extension}`);
      await writeFile(path.join(folder, name), audio);
      return { lineCount: lines.length, mediaType, name };
    }),
  );
};

export const readRecording = async (
  folder: string,
  name: RecordingName,
): Promise<Uint8Array<ArrayBuffer>> => {
  const bytes = await readFile(path.join(folder, name)).catch(() => undefined);
  if (!bytes) {
    throw new Error("This recording is no longer in the recordings folder");
  }
  return new Uint8Array(bytes);
};
