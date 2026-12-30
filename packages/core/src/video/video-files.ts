import { randomUUID } from "node:crypto";
import { mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { LANGUAGES, type Language } from "@packages/db/episodes/languages";

const WORK_PREFIX = "work-";
const EXTENSION = ".mp4";
const LANGUAGE_FILE = new RegExp(`^(${LANGUAGES.join("|")})-(.+)$`);

/** A finished video: its file, when it was made, and the key of what it was made from. */
export interface VideoFile {
  key: string;
  madeAt: number;
  path: string;
}

const list = (folder: string): Promise<string[]> => readdir(folder).catch(() => []);

// A file that another program holds stays: the app must still start, and a made video stays made.
const remove = (target: string): Promise<void> =>
  rm(target, { force: true, maxRetries: 3, recursive: true }).catch(() => undefined);

export const newWorkFolder = async (videos: string): Promise<string> => {
  const folder = path.join(videos, `${WORK_PREFIX}${randomUUID()}`);
  await mkdir(folder, { recursive: true });
  return folder;
};

export const removeWorkFolder = remove;

/** Those that a crash or a quit left behind. */
export const removeLeftovers = async (videos: string): Promise<void> => {
  const names = await list(videos);
  await Promise.all(
    names
      .filter((name) => name.startsWith(WORK_PREFIX))
      .map((name) => remove(path.join(videos, name))),
  );
};

const fileLanguage = (name: string): Language | "legacy" => {
  const match = LANGUAGE_FILE.exec(path.basename(name, EXTENSION));
  const language = match?.[1];
  return LANGUAGES.find((code) => code === language) ?? "legacy";
};

const fileKey = (name: string): string => {
  const stem = path.basename(name, EXTENSION);
  const match = LANGUAGE_FILE.exec(stem);
  return match?.[2] ?? stem;
};

const belongsTo = (name: string, language: Language, isSource: boolean): boolean => {
  const ofFile = fileLanguage(name);
  if (ofFile === language) {
    return true;
  }
  return isSource && ofFile === "legacy";
};

/** The video of one language. The wanted key, else a legacy source file, else the newest of that language. */
export const findVideo = async (
  videos: string,
  episodeId: EpisodeId,
  wanted: string | undefined,
  language: Language,
  isSource: boolean,
): Promise<VideoFile | undefined> => {
  const folder = path.join(videos, episodeId);
  const names = (await list(folder)).filter(
    (name) => name.endsWith(EXTENSION) && belongsTo(name, language, isSource),
  );
  const files = await Promise.all(
    names.map(async (name) => {
      const file = path.join(folder, name);
      const { mtimeMs } = await stat(file);
      return { key: fileKey(name), madeAt: mtimeMs, path: file };
    }),
  );
  const prefixed = `${language}-${wanted ?? ""}`;
  const wantedFile = files.find(({ path: file }) => path.basename(file, EXTENSION) === prefixed);
  if (wantedFile) {
    return wantedFile;
  }
  if (isSource && wanted) {
    const legacy = files.find(({ path: file }) => path.basename(file, EXTENSION) === wanted);
    if (legacy) {
      return legacy;
    }
  }
  const [newest] = [...files].sort((a, b) => b.madeAt - a.madeAt);
  return newest;
};

/** Moves a finished video into place and removes the older ones of the same language. */
export const keepVideo = async (
  videos: string,
  episodeId: EpisodeId,
  key: string,
  finished: string,
  language: Language,
  isSource: boolean,
): Promise<void> => {
  const folder = path.join(videos, episodeId);
  await mkdir(folder, { recursive: true });
  const name = `${language}-${key}${EXTENSION}`;
  await rename(finished, path.join(folder, name)).catch((cause: unknown) => {
    const problem = "The old video could not be replaced. Close the program that plays it.";
    throw new Error(problem, { cause });
  });
  const older = (await list(folder)).filter(
    (other) => other !== name && belongsTo(other, language, isSource),
  );
  await Promise.all(older.map((other) => remove(path.join(folder, other))));
};
