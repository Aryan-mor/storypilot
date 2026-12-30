import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { readPicture } from "@packages/core/pictures/picture-files";
import { pictureNameSchema, type PictureName } from "@packages/db/pictures/picture-name";
import type { PictureFile } from "@packages/pictures/picture-file";
import { MAX_FILE_BYTES } from "@packages/pictures/picture-limits";
import { toPictureFile } from "@packages/services/picture-file";

/** How an agent says which picture to take, in place of the file dialog of the app. */
export const chosenPictureFields = {
  file: z
    .string()
    .optional()
    .describe("The full path of a PNG, JPEG or WebP file on this computer. Or give picture"),
  picture: pictureNameSchema
    .optional()
    .describe("The name of a picture that StoryPilot saved before. Or give file"),
};

interface ChosenPicture {
  file?: string | undefined;
  picture?: PictureName | undefined;
}

const readLocalFile = async (file: string): Promise<PictureFile> => {
  // A network path would make Windows send the user's login to that server.
  if (!path.isAbsolute(file) || /^[\\/]{2}/.test(file)) {
    throw new Error("Give the full path of a file on this computer");
  }
  const info = await stat(file).catch(() => undefined);
  if (!info?.isFile()) {
    throw new Error("There is no file at this path");
  }
  if (info.size > MAX_FILE_BYTES) {
    throw new Error("The picture is too big.");
  }
  return toPictureFile(await readFile(file));
};

export const readChosenPicture = async (
  folder: string,
  { file, picture }: ChosenPicture,
): Promise<PictureFile> => {
  if (file !== undefined && picture === undefined) {
    return readLocalFile(file);
  }
  if (picture !== undefined && file === undefined) {
    return readPicture(folder, picture);
  }
  throw new Error("Give either file or picture");
};
