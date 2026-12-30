import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pictureNameSchema, type PictureName } from "@packages/db/pictures/picture-name";
import type { PictureFile } from "@packages/pictures/picture-file";
import { PICTURE_EXTENSIONS, PICTURE_MEDIA_TYPES } from "@packages/pictures/picture-options";

export const savePicture = async (
  folder: string,
  id: string,
  { bytes, mediaType }: PictureFile,
): Promise<PictureName> => {
  const name = pictureNameSchema.parse(`${id}.${PICTURE_EXTENSIONS[mediaType]}`);
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, name), bytes);
  return name;
};

export const readPicture = async (folder: string, name: PictureName): Promise<PictureFile> => {
  const mediaType = PICTURE_MEDIA_TYPES.find((type) => name.endsWith(PICTURE_EXTENSIONS[type]));
  const bytes = await readFile(path.join(folder, name)).catch(() => undefined);
  if (!mediaType || !bytes) {
    throw new Error("This picture is no longer in the pictures folder");
  }
  return { bytes: new Uint8Array(bytes), mediaType };
};
