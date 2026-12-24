import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PictureFile } from "@packages/protocol/files";
import { PICTURE_EXTENSIONS } from "@packages/protocol/picture-options";

/** Writes the picture and returns where it is. */
export const savePicture = async (
  folder: string,
  name: string,
  { bytes, mediaType }: PictureFile,
): Promise<string> => {
  const file = path.join(folder, `${name}.${PICTURE_EXTENSIONS[mediaType]}`);
  await mkdir(folder, { recursive: true });
  await writeFile(file, bytes);
  return file;
};
