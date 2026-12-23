import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PictureFile } from "@packages/protocol/files";
import type { PictureMediaType } from "@packages/protocol/picture-options";

const EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const satisfies Record<PictureMediaType, string>;

/** Writes the picture and returns where it is. */
export const savePicture = async (
  folder: string,
  name: string,
  { bytes, mediaType }: PictureFile,
): Promise<string> => {
  const file = path.join(folder, `${name}.${EXTENSIONS[mediaType]}`);
  await mkdir(folder, { recursive: true });
  await writeFile(file, bytes);
  return file;
};
