import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/** File by file, because `cp` cannot copy from inside a packed app. */
export const copyFonts = async (from: string, to: string): Promise<void> => {
  await mkdir(to, { recursive: true });
  for (const name of await readdir(from)) {
    await writeFile(path.join(to, name), await readFile(path.join(from, name)));
  }
};
