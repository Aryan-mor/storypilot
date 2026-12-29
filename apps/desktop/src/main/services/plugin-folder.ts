import { cp, lstat, mkdir, readdir, realpath, rename, rm } from "node:fs/promises";
import path from "node:path";
import { readPlugin, type InstalledPlugin } from "@packages/services/plugin-manifest";
import { createTurns } from "./in-turn";

export interface Candidate {
  plugin: InstalledPlugin;
  /** What is installed under the same id now, for the question before it is replaced. */
  replaces?: string;
}

const isInside = (parent: string, child: string): boolean => {
  const way = path.relative(parent, child);
  // An absolute way means another drive.
  return !path.isAbsolute(way) && way.split(path.sep)[0] !== "..";
};

const remove = (folder: string): Promise<void> =>
  rm(folder, { force: true, maxRetries: 5, recursive: true });

const exists = (folder: string): Promise<boolean> =>
  lstat(folder).then(
    () => true,
    () => false,
  );

/** A link would keep a part of the plugin outside the copy. */
const refuseLinks = async (source: string): Promise<boolean> => {
  const found = await lstat(source);
  if (found.isSymbolicLink()) {
    throw new Error("A plugin folder cannot contain links.");
  }
  return true;
};

const describePlugin = ({ id, makes, name, settings, version }: InstalledPlugin): string =>
  JSON.stringify([id, name, version, makes, settings]);

/** Puts `staged` where `target` is. The old one stays when that fails. */
const swap = async (staged: string, target: string, old: string): Promise<void> => {
  await remove(old);
  const hadOne = await exists(target);
  if (hadOne) {
    await rename(target, old);
  }
  try {
    await rename(staged, target);
  } catch (error) {
    if (hadOne) {
      await rename(old, target);
    }
    throw error;
  }
  await remove(old).catch(() => undefined);
};

/** A broken folder is left out. The names with a dot are copies that were not finished. */
const readInstalled = async (root: string): Promise<InstalledPlugin[]> => {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
  const folders = entries.filter((entry) => entry.isDirectory()).map(({ name }) => name);
  const plugins = await Promise.all(
    folders.sort().map(async (folder) => {
      const plugin = await readPlugin(path.join(root, folder)).catch(() => undefined);
      return plugin?.id === folder ? plugin : undefined;
    }),
  );
  return plugins.filter((plugin) => plugin !== undefined);
};

/** The installed plugins, in one folder for each id. The list is kept in memory. */
export const createPluginFolder = (root: string) => {
  let installed: readonly InstalledPlugin[] = [];
  const inTurn = createTurns();

  const load = async (): Promise<void> => {
    installed = await readInstalled(root);
  };

  /** A folder that holds the plugins, or is one of them, cannot be copied among them. */
  const checkSource = async (source: string): Promise<string> => {
    await mkdir(root, { recursive: true });
    const [from, to] = await Promise.all([realpath(source), realpath(root)]);
    if (isInside(to, from)) {
      throw new Error("This folder is already among the installed plugins.");
    }
    if (isInside(from, to)) {
      throw new Error("This folder contains StoryPilot's plugins, so it cannot be installed.");
    }
    return from;
  };

  return {
    inspect: async (source: string): Promise<Candidate> => {
      const plugin = await readPlugin(await checkSource(source));
      const target = path.join(root, plugin.id);
      if (!(await exists(target))) {
        return { plugin };
      }
      const current = await readPlugin(target).catch(() => undefined);
      const replaces = current ? `version ${current.version}` : "a copy that is broken";
      return { plugin, replaces };
    },

    /** Copies beside the installed one first, so that a failed copy leaves that one working. */
    install: (source: string, confirmed: InstalledPlugin): Promise<void> =>
      inTurn(async () => {
        const from = await checkSource(source);
        const staged = path.join(root, `.new-${confirmed.id}`);
        try {
          await remove(staged);
          await cp(from, staged, { filter: refuseLinks, recursive: true });
          if (describePlugin(await readPlugin(staged)) !== describePlugin(confirmed)) {
            throw new Error("The folder changed while you were asked. Install it again.");
          }
          await swap(
            staged,
            path.join(root, confirmed.id),
            path.join(root, `.old-${confirmed.id}`),
          );
        } finally {
          await remove(staged);
          await load();
        }
      }),

    load,
    read: (): readonly InstalledPlugin[] => installed,

    /** Only an id from the list becomes a path. */
    remove: (id: string): Promise<void> =>
      inTurn(async () => {
        const plugin = installed.find((one) => one.id === id);
        if (!plugin) {
          throw new Error("This plugin is not installed.");
        }
        // Renamed first, so that a delete that fails halfway leaves no half plugin.
        const old = path.join(root, `.old-${plugin.id}`);
        await remove(old);
        await rename(path.join(root, plugin.id), old);
        await load();
        await remove(old).catch(() => undefined);
      }),
  };
};
export type PluginFolder = ReturnType<typeof createPluginFolder>;
