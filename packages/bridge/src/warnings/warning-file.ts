import { z } from "zod";
import { readJsonFile, writeJsonFile } from "../json-file";
import { SITE_NAMES, SITES, type Site, type WarningStore } from "./warning-lock";

const fileSchema = z.partialRecord(z.enum(SITES), z.string());

const unreadable = (site: Site): [Site, string] => [
  site,
  `It is not known whether ${SITE_NAMES[site]} showed a warning, because the saved file cannot be read. Look in ${SITE_NAMES[site]} before you continue.`,
];

/** Keeps the warnings in a JSON file. A file that cannot be read locks every site. */
export const createWarningFile = (file: string): WarningStore => ({
  read: () => {
    try {
      const saved = readJsonFile(file, fileSchema) ?? {};
      return new Map(
        SITES.flatMap((site) => {
          const problem = saved[site];
          return problem === undefined ? [] : [[site, problem]];
        }),
      );
    } catch {
      return new Map(SITES.map(unreadable));
    }
  },
  write: (warnings) => {
    writeJsonFile(file, Object.fromEntries(warnings));
  },
});
