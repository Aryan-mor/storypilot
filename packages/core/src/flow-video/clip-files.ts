import { copyFile, mkdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import type { FlowTakeId } from "@packages/db/flow-scenes/flow-ids";
import { probeClip } from "@packages/render/probe";

const MAX_CLIP_BYTES = 500 * 1024 * 1024;

export const flowClipPath = (folder: string, id: FlowTakeId): string =>
  path.join(folder, `${id}.mp4`);

/** Copies a finished clip into the app's own folder. A file that is no video is not kept. */
export const keepClip = async (
  folder: string,
  id: FlowTakeId,
  source: string,
  probe: typeof probeClip = probeClip,
): Promise<void> => {
  await mkdir(folder, { recursive: true });
  const target = flowClipPath(folder, id);
  const part = `${target}.part.mp4`;
  try {
    await copyFile(source, part);
    await probe(part);
    await rename(part, target);
  } finally {
    await rm(part, { force: true }).catch(() => undefined);
  }
};

/** Refuses what the user should not be able to give as their own clip. */
export const checkOwnClip = async (file: string): Promise<void> => {
  // A network path would make Windows send the user's login to that server.
  if (!path.isAbsolute(file) || /^[\\/]{2}/.test(file)) {
    throw new Error("Give the full path of a file on this computer");
  }
  if (path.extname(file).toLowerCase() !== ".mp4") {
    throw new Error("Give an mp4 file");
  }
  const info = await stat(file).catch(() => undefined);
  if (!info?.isFile()) {
    throw new Error("There is no file at this path");
  }
  if (info.size > MAX_CLIP_BYTES) {
    throw new Error("The video is too big");
  }
};
