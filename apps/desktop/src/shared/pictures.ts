import { z } from "zod";
import type { PictureState } from "@packages/core/pictures/picture-maker";
import type { Problem } from "@packages/core/problem";
import { storyIdSchema } from "@packages/db/stories/story-id";
import type { PictureFile } from "@packages/pictures/picture-file";
import { MAX_FILE_BYTES, MAX_REFERENCES } from "@packages/pictures/picture-limits";
import { PICTURE_MEDIA_TYPES } from "@packages/pictures/picture-options";
import { pictureRequestSchema } from "@packages/pictures/picture-request";
import { toPictureFile } from "@packages/services/picture-file";

export type { PictureState } from "@packages/core/pictures/picture-maker";

/** The bytes of a picture file that the user chose. */
export const chosenPictureSchema = z.instanceof(Uint8Array<ArrayBuffer>).transform(toPictureFile);

const pictureFileSchema = z.object({
  bytes: z
    .instanceof(Uint8Array<ArrayBuffer>)
    .refine(
      ({ length }) => length > 0 && length <= MAX_FILE_BYTES,
      "A picture is empty or too big",
    ),
  mediaType: z.enum(PICTURE_MEDIA_TYPES, "Use PNG, JPEG or WebP pictures"),
});

export const pictureInputSchema = z.object({
  references: z.array(pictureFileSchema).max(MAX_REFERENCES, "Too many reference pictures"),
  request: pictureRequestSchema,
  storyId: storyIdSchema.optional(),
});

/** What the form sends. The media type is what the browser says, so it is not checked yet. */
export interface PictureInput {
  references: { bytes: Uint8Array<ArrayBuffer>; mediaType: string }[];
  request: z.input<typeof pictureRequestSchema>;
  /** Makes the picture in the Flow project of this story. */
  storyId?: string | undefined;
}

export type StartPictureResult = Problem | { ok: true };

export type OpenPictureResult = Problem | { file: PictureFile; ok: true };

export interface PicturesApi {
  /** Forgets the last result, also a warning from Flow. */
  clear: () => Promise<void>;
  /** Returns a function that stops listening. */
  onState: (onChange: (state: PictureState) => void) => () => void;
  /** Reads a saved picture by its file name. */
  open: (name: string) => Promise<OpenPictureResult>;
  read: () => Promise<PictureState>;
  start: (input: PictureInput) => Promise<StartPictureResult>;
  stop: () => Promise<void>;
}
