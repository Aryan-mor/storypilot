import type { PictureShape, PictureSize } from "@packages/pictures/picture-options";

/** For services that take a size in pixels, not a shape. */
export const PICTURE_PIXELS = {
  "1k": { "1:1": "1024x1024", "9:16": "720x1280", "16:9": "1280x720" },
  "2k": { "1:1": "2048x2048", "9:16": "1152x2048", "16:9": "2048x1152" },
} as const satisfies Record<PictureSize, Record<PictureShape, `${number}x${number}`>>;
