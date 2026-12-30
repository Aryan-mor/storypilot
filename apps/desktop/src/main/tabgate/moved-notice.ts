import { access, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ServiceStore } from "@packages/services/settings";
import { TABGATE_FILE } from "./tabgate-file";
import { tabgateWorks } from "./tabgate-works";

const PAIRING_FILE = "extension-pairing.bin";
const SHOWN_FILE = "tabgate-notice-shown";

const exists = (file: string): Promise<boolean> =>
  access(file).then(
    () => true,
    () => false,
  );

/**
 * True once, for a user who paired the extension with this app, still uses Gemini or Flow and has
 * no tabgate connection.
 */
export const takeMovedNotice = async (folder: string, services: ServiceStore): Promise<boolean> => {
  const has = (name: string): Promise<boolean> => exists(path.join(folder, name));
  const isDue =
    tabgateWorks(services).length > 0 &&
    (await has(PAIRING_FILE)) &&
    !(await has(TABGATE_FILE)) &&
    !(await has(SHOWN_FILE));
  if (isDue) {
    await writeFile(path.join(folder, SHOWN_FILE), "");
  }
  return isDue;
};
