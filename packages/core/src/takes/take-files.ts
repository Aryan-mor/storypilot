import { randomUUID } from "node:crypto";
import { mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import type { TakeId } from "@packages/db/takes/take-id";

const WORK_PREFIX = "work-";
const EXTENSION = ".mp4";

const remove = (target: string): Promise<void> =>
  rm(target, { force: true, maxRetries: 3, recursive: true }).catch(() => undefined);

export const takeFilePath = (takesFolder: string, id: TakeId): string =>
  path.join(takesFolder, `${id}${EXTENSION}`);

export const takeLogPath = (logsFolder: string, id: string): string =>
  path.join(logsFolder, `${id}.log`);

export const newTakeWorkFolder = async (takesFolder: string): Promise<string> => {
  const folder = path.join(takesFolder, `${WORK_PREFIX}${randomUUID()}`);
  await mkdir(folder, { recursive: true });
  return folder;
};

export const removeTakeWorkFolder = remove;

/** Removes temporary folders that a crash or quit left behind. */
export const removeTakeLeftovers = async (takesFolder: string): Promise<void> => {
  const names = await readdir(takesFolder).catch(() => []);
  await Promise.all(
    names
      .filter((name) => name.startsWith(WORK_PREFIX))
      .map((name) => remove(path.join(takesFolder, name))),
  );
};

export const keepTakeFile = async (
  takesFolder: string,
  id: TakeId,
  finished: string,
): Promise<string> => {
  await mkdir(takesFolder, { recursive: true });
  const target = takeFilePath(takesFolder, id);
  await rename(finished, target);
  return target;
};

export const findTakeFile = async (
  takesFolder: string,
  id: TakeId,
): Promise<string | undefined> => {
  const file = takeFilePath(takesFolder, id);
  return (await stat(file).catch(() => undefined)) ? file : undefined;
};

export const removeTakeFile = (takesFolder: string, id: TakeId): Promise<void> =>
  remove(takeFilePath(takesFolder, id));
