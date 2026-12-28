import { readFileSync, renameSync, writeFileSync } from "node:fs";
import type { z } from "zod";

const isMissingFile = (error: unknown): boolean =>
  error instanceof Error && "code" in error && error.code === "ENOENT";

/** Undefined while there is no file. Throws when the file cannot be read or does not fit. */
export const readJsonFile = <Schema extends z.ZodType>(
  file: string,
  schema: Schema,
): z.output<Schema> | undefined => {
  try {
    return schema.parse(JSON.parse(readFileSync(file, "utf8")));
  } catch (error) {
    if (isMissingFile(error)) {
      return undefined;
    }
    throw error;
  }
};

/** Renamed into place, so that a crash does not leave half a file. */
export const writeJsonFile = (file: string, value: unknown): void => {
  writeFileSync(`${file}.tmp`, JSON.stringify(value));
  renameSync(`${file}.tmp`, file);
};
