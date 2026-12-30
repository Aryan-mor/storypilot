import type { PictureFile } from "@packages/pictures/picture-file";
import { MAX_FILE_BYTES } from "@packages/pictures/picture-limits";
import type { PictureMediaType } from "@packages/pictures/picture-options";

const startsWith = (bytes: Uint8Array, start: readonly number[], at = 0): boolean =>
  start.every((byte, index) => bytes[at + index] === byte);

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];

const mediaTypeOf = (bytes: Uint8Array): PictureMediaType | undefined => {
  if (startsWith(bytes, PNG)) {
    return "image/png";
  }
  if (startsWith(bytes, JPEG)) {
    return "image/jpeg";
  }
  return startsWith(bytes, RIFF) && startsWith(bytes, WEBP, 8) ? "image/webp" : undefined;
};

/** Takes the type from the first bytes, because what a service, program or file name declares can be wrong. */
export const toPictureFile = (bytes: Uint8Array): PictureFile => {
  if (bytes.length > MAX_FILE_BYTES) {
    throw new Error("The picture is too big.");
  }
  const mediaType = mediaTypeOf(bytes);
  if (!mediaType) {
    throw new Error("This is not a PNG, JPEG or WebP picture.");
  }
  return { bytes: new Uint8Array(bytes), mediaType };
};
