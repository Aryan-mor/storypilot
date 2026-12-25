import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { PLUGIN_WORKS, type PluginInfo } from "./service-types";

const MANIFEST = "plugin.json";

/** Stays inside the folder on every system, whichever way its slashes lean. */
const isInsidePath = (file: string): boolean =>
  !path.posix.isAbsolute(file) &&
  !path.win32.isAbsolute(file) &&
  // Also refuses `C:file.js`, which is relative to another drive.
  !file.includes(":") &&
  !file.split(/[\\/]/).includes("..");

const textUpTo = (field: string, length: number) => {
  const error = `${MANIFEST}: "${field}" must be a text of 1 to ${String(length)} characters`;
  // No line breaks, so that a name cannot add lines to the question before an install.
  return z
    .string({ error })
    .trim()
    .min(1, error)
    .max(length, error)
    .regex(/^\P{Cc}*$/u, error);
};

const ID_ERROR = `${MANIFEST}: "id" must be up to 40 lower-case letters, digits and dashes`;
const MAKES_ERROR = `${MANIFEST}: "makes" must be a list with "chat", "picture" or both`;
const MAIN_ERROR = `${MANIFEST}: "main" must be a .js, .mjs or .cjs file inside the folder`;

const manifestSchema = z.object(
  {
    id: z.string({ error: ID_ERROR }).regex(/^[a-z0-9][a-z0-9-]{0,39}$/, ID_ERROR),
    main: z
      .string({ error: MAIN_ERROR })
      .regex(/\.[cm]?js$/, MAIN_ERROR)
      .refine(isInsidePath, MAIN_ERROR),
    makes: z
      .array(z.enum(PLUGIN_WORKS, { error: "This plugin needs a newer StoryPilot" }), {
        error: MAKES_ERROR,
      })
      .min(1, MAKES_ERROR)
      .transform((works) => [...new Set(works)]),
    name: textUpTo("name", 60),
    version: textUpTo("version", 20),
  },
  { error: `${MANIFEST} must hold one object` },
);

export interface InstalledPlugin extends PluginInfo {
  /** The full path of the script. */
  main: string;
}

const readJson = async (folder: string): Promise<unknown> => {
  const text = await readFile(path.join(folder, MANIFEST), "utf8").catch(() => {
    throw new Error(`This folder has no ${MANIFEST} that can be read.`);
  });
  try {
    // Some editors on Windows start a file with a byte order mark.
    return JSON.parse(text.replace(/^\uFEFF/, "")) as unknown;
  } catch {
    throw new Error(`${MANIFEST} is not valid JSON.`);
  }
};

/** Reads and checks the plugin in a folder. Its messages are for the user. */
export const readPlugin = async (folder: string): Promise<InstalledPlugin> => {
  const parsed = manifestSchema.safeParse(await readJson(folder));
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? `${MANIFEST} is not valid.`);
  }
  const main = path.resolve(folder, parsed.data.main);
  const isFile = await stat(main).then(
    (found) => found.isFile(),
    () => false,
  );
  if (!isFile) {
    throw new Error(`${MANIFEST}: there is no file "${parsed.data.main}".`);
  }
  return { ...parsed.data, main };
};
