import { z } from "zod";
import { readPicture } from "@packages/core/pictures/picture-files";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import type { PictureFile } from "@packages/pictures/picture-file";
import { defineTool } from "../define-tool";
import { READ } from "../hints";

export const VIEW_TOOL = defineTool({
  annotations: READ,
  content: ({ bytes, mediaType }: PictureFile) => [
    { data: Buffer.from(bytes).toString("base64"), mimeType: mediaType, type: "image" },
  ],
  description:
    "Look at a saved picture, by the name that other tools give as picture, newPicture, facePhoto or referencePicture. Look at a picture before you approve it.",
  input: z.object({ picture: pictureNameSchema }),
  name: "pictures_view",
  run: ({ folder }, { picture }) => readPicture(folder, picture),
});
