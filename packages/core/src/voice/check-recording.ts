import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { saveRecordingFiles } from "@packages/db/recordings/query";
import type { RecordingFile, RecordingId } from "@packages/db/recordings/recording-file";
import type { cutRecording } from "@packages/render/clip";
import { readRecording } from "./recording-files";

export type CutRecording = typeof cutRecording;

/** The texts that each file of a recording speaks, in the order of the files. */
export const linesOfFiles = (
  files: readonly RecordingFile[],
  lines: readonly string[],
): string[][] => {
  let start = 0;
  return files.map(({ lineCount }) => lines.slice(start, (start += lineCount)));
};

interface CheckTools {
  cut: CutRecording;
  db: Database;
  folder: string;
}

interface SavedRecording {
  episodeId: EpisodeId;
  files: readonly RecordingFile[];
  id: RecordingId;
}

/**
 * Marks every file whose lines cannot be told apart. A check that cannot run marks nothing, and it
 * runs again when the video is made.
 */
export const checkRecording = async (
  { cut, db, folder }: CheckTools,
  { episodeId, files, id }: SavedRecording,
  lines: readonly string[],
): Promise<void> => {
  const texts = linesOfFiles(files, lines);
  const checked: RecordingFile[] = [];
  try {
    for (const [index, file] of files.entries()) {
      const isUnclear =
        file.lineCount > 1 &&
        !(await cut(await readRecording(folder, file.name), texts[index] ?? []));
      checked.push(isUnclear ? { ...file, isUnclear } : file);
    }
  } catch {
    return;
  }
  saveRecordingFiles(db, episodeId, id, checked);
};
