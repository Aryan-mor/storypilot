import { z } from "zod";
import { MAX_PICTURE_NOTE_LENGTH } from "@packages/core/pictures/picture-limits";
import type { Problem } from "@packages/core/problem";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import { placeIdSchema } from "@packages/db/places/place-id";
import { chosenPictureSchema } from "./pictures";

export const drawPlaceSchema = z.object({
  /** What to do differently this time. */
  note: z.string().trim().max(MAX_PICTURE_NOTE_LENGTH).optional(),
  placeId: placeIdSchema,
});
export type DrawPlaceInput = z.input<typeof drawPlaceSchema>;

export const choosePlaceSchema = z.object({
  bytes: chosenPictureSchema,
  placeId: placeIdSchema,
});
export type ChoosePlaceInput = z.input<typeof choosePlaceSchema>;

export const placeApprovalSchema = z.object({
  /** The picture that the user looked at. */
  picture: pictureNameSchema,
  placeId: placeIdSchema,
});
export type PlaceApproval = z.input<typeof placeApprovalSchema>;

/** What only the user can do. Everything else about places is a command. */
export interface PlacesApi {
  approvePicture: (input: PlaceApproval) => Promise<Problem | { ok: true }>;
  choosePicture: (input: ChoosePlaceInput) => Promise<Problem | { ok: true }>;
  startPicture: (input: DrawPlaceInput) => Promise<Problem | { ok: true }>;
}
