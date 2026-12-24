export const PICTURE_SHAPES = ["9:16", "16:9", "1:1"] as const;
export type PictureShape = (typeof PICTURE_SHAPES)[number];

export const PICTURE_SIZES = ["2k", "1k"] as const;
export type PictureSize = (typeof PICTURE_SIZES)[number];

export const PICTURE_MEDIA_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export type PictureMediaType = (typeof PICTURE_MEDIA_TYPES)[number];

export const PICTURE_EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const satisfies Record<PictureMediaType, string>;

/** Flow starts a picture only when a person presses its button, so two steps wait for the user. */
export const PICTURE_STEPS = [
  "opening",
  "preparing",
  "waitingForPress",
  "waitingForRetry",
  "making",
  "saving",
] as const;
export type PictureStep = (typeof PICTURE_STEPS)[number];
