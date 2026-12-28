import { imageSize } from "image-size";
import type { PictureMediaType } from "@packages/protocol/picture-options";

const MEDIA_TYPES: ReadonlyMap<string, PictureMediaType> = new Map([
  ["jpg", "image/jpeg"],
  ["png", "image/png"],
  ["webp", "image/webp"],
]);

export interface PictureFacts {
  height: number;
  mediaType: PictureMediaType;
  width: number;
}

/** Read from the bytes themselves. Undefined for what is not a PNG, JPEG or WebP picture. */
export const readPicture = (bytes: Uint8Array): PictureFacts | undefined => {
  try {
    const { height, type, width } = imageSize(bytes);
    const mediaType = MEDIA_TYPES.get(type ?? "");
    return mediaType ? { height, mediaType, width } : undefined;
  } catch {
    return undefined;
  }
};
