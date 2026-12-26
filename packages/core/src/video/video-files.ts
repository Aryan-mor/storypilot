import { randomUUID } from "node:crypto";
import { mkdir, readdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import type { EpisodeId } from "@packages/db/episodes/episode-id";

const WORK_PREFIX = "work-";
const EXTENSION = ".mp4";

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

/** The video of an episode. That of `wanted` when it is there, otherwise the newest one. */
export const findVideo = async (
  videos: string,
  episodeId: EpisodeId,
  wanted: string | undefined,
): Promise<VideoFile | undefined> => {
  const folder = path.join(videos, episodeId);
  const names = (await list(folder)).filter((name) => name.endsWith(EXTENSION));
  const files = await Promise.all(
    names.map(async (name) => {
      const file = path.join(folder, name);
      const { mtimeMs } = await stat(file);
      return { key: path.basename(name, EXTENSION), madeAt: mtimeMs, path: file };
    }),
  );
  const [newest] = [...files].sort((a, b) => b.madeAt - a.madeAt);
  return files.find(({ key }) => key === wanted) ?? newest;
};

/** Moves a finished video into place and removes the older ones of the episode. */
export const keepVideo = async (
  videos: string,
  episodeId: EpisodeId,
  key: string,
  finished: string,
): Promise<void> => {
  const folder = path.join(videos, episodeId);
  await mkdir(folder, { recursive: true });
  const name = `${key}${EXTENSION}`;
  await rename(finished, path.join(folder, name)).catch((cause: unknown) => {
    const problem = "The old video could not be replaced. Close the program that plays it.";
    throw new Error(problem, { cause });
  });
  const older = (await list(folder)).filter((other) => other !== name);
  await Promise.all(older.map((other) => remove(path.join(folder, other))));
};
