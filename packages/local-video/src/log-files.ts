import { mkdir, readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";

const KEPT_LOGS = 50;
const EXTENSION = ".log";
/** The end of a log says what went wrong. */
const SHOWN_LENGTH = 20_000;

/** The oldest first, because each name starts with its time. */
const listLogs = async (folder: string): Promise<string[]> => {
  const names = await readdir(folder).catch(() => []);
  return names.filter((name) => name.endsWith(EXTENSION)).sort();
};

/** A new log file for one video. Older ones are removed, except the newest. */
export const newLogFile = async (folder: string, now = new Date()): Promise<string> => {
  await mkdir(folder, { recursive: true });
  const old = (await listLogs(folder)).slice(0, -(KEPT_LOGS - 1));
  await Promise.all(old.map((name) => rm(path.join(folder, name), { force: true })));
  return path.join(folder, `${now.toISOString().replaceAll(/[:.]/g, "-")}${EXTENSION}`);
};

/** The end of the newest log, or empty when nothing was made yet. */
export const readNewestLog = async (folder: string): Promise<string> => {
  const newest = (await listLogs(folder)).at(-1);
  return newest ? (await readFile(path.join(folder, newest), "utf8")).slice(-SHOWN_LENGTH) : "";
};
