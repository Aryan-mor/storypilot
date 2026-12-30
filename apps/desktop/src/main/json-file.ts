import { renameSync, writeFileSync } from "node:fs";

/** Renamed into place, so that a crash does not leave half a file. */
export const writeJsonFile = (file: string, value: unknown): void => {
  writeFileSync(`${file}.tmp`, JSON.stringify(value));
  renameSync(`${file}.tmp`, file);
};
