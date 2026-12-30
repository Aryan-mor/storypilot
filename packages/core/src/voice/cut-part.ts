import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { saveRecordingFiles } from "@packages/db/recordings/query";
import type { Clip } from "@packages/render/clip";
import { linesOfFiles, type CutRecording } from "./check-recording";
import { readRecording } from "./recording-files";
import type { VoicePart } from "./voice-parts";

interface CutterTools {
  cut: CutRecording;
  db: Database;
  /** The folder of the recordings. */
  folder: string;
}

export type PartCutter = (
  episodeId: EpisodeId,
  part: VoicePart,
  signal: AbortSignal,
) => Promise<Clip[]>;

/** Gives a clip for each line of a part. A file that cannot be cut is marked, so it is recorded again. */
export const createPartCutter =
  ({ cut, db, folder }: CutterTools): PartCutter =>
  async (episodeId, { lines, recording, title }, signal) => {
    if (!recording) {
      throw new Error(`${title} is not recorded`);
    }
    const texts = linesOfFiles(
      recording.files,
      lines.map(({ text }) => text),
    );
    const styles = linesOfFiles(
      recording.files,
      lines.map(({ style }) => style),
    );
    const clips: Clip[] = [];
    for (const [index, file] of recording.files.entries()) {
      const audio = await readRecording(folder, file.name);
      const cutClips = await cut(audio, texts[index] ?? [], signal);
      if (cutClips) {
        const fileStyles = styles[index] ?? [];
        clips.push(
          ...cutClips.map((clip, clipIndex) => ({
            ...clip,
            style: fileStyles[clipIndex] ?? clip.style,
          })),
        );
        continue;
      }
      if (file.lineCount === 1) {
        throw new Error(`${title} has a recording without any sound. Record it again.`);
      }
      const files = recording.files.map((other) =>
        other.name === file.name ? { ...other, isUnclear: true } : other,
      );
      saveRecordingFiles(db, episodeId, recording.id, files);
      throw new Error(`The lines of ${title} cannot be told apart. Record it again.`);
    }
    return clips;
  };
