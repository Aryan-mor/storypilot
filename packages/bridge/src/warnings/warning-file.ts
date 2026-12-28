import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { SITE_NAMES, SITES, type Site, type WarningStore } from "./warning-lock";

const fileSchema = z.partialRecord(z.enum(SITES), z.string());

const isMissingFile = (error: unknown): boolean =>
  error instanceof Error && "code" in error && error.code === "ENOENT";

const unreadable = (site: Site): [Site, string] => [
  site,
  `It is not known whether ${SITE_NAMES[site]} showed a warning, because the saved file cannot be read. Look in ${SITE_NAMES[site]} before you continue.`,
];

/** Keeps the warnings in a JSON file. A file that cannot be read locks every site. */
export const createWarningFile = (file: string): WarningStore => ({
  read: () => {
    try {
      const saved = fileSchema.parse(JSON.parse(readFileSync(file, "utf8")));
      return new Map(
        SITES.flatMap((site) => {
          const problem = saved[site];
          return problem === undefined ? [] : [[site, problem]];
        }),
      );
    } catch (error) {
      return new Map(isMissingFile(error) ? [] : SITES.map(unreadable));
    }
  },
  write: (warnings) => {
    // Renamed into place, so that a crash does not leave half a file.
    writeFileSync(`${file}.tmp`, JSON.stringify(Object.fromEntries(warnings)));
    renameSync(`${file}.tmp`, file);
  },
});
