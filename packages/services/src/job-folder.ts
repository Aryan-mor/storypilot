import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

export interface JobFile {
  bytes: Uint8Array;
  name: string;
}

/**
 * Runs `work` in a new folder that holds `request.json` and the files, and deletes the folder
 * afterwards.
 */
export const inJobFolder = async <Result>(
  request: object,
  files: readonly JobFile[],
  work: (folder: string) => Promise<Result>,
): Promise<Result> => {
  const folder = await mkdtemp(path.join(tmpdir(), "storypilot-job-"));
  try {
    const json = JSON.stringify({ version: 1, ...request });
    await writeFile(path.join(folder, "request.json"), json);
    for (const { bytes, name } of files) {
      await writeFile(path.join(folder, name), bytes);
    }
    return await work(folder);
  } finally {
    // A program that was just ended can hold the folder for a moment. A folder that stays must not
    // lose a result that was paid for.
    await rm(folder, { force: true, maxRetries: 10, recursive: true, retryDelay: 100 }).catch(
      () => undefined,
    );
  }
};
