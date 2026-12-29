import { z } from "zod";
import { MAX_PICTURE_NOTE_LENGTH } from "@packages/core/pictures/picture-limits";
import type { Problem } from "@packages/core/problem";
import { characterIdSchema, lookIdSchema } from "@packages/db/characters/character-id";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import { chosenPictureSchema } from "./pictures";

const sheetSchema = z.discriminatedUnion("kind", [
  z.object({ characterId: characterIdSchema, kind: z.literal("identity") }),
  z.object({ kind: z.literal("outfit"), lookId: lookIdSchema }),
]);
/** The identity sheet of a character, or the outfit sheet of a look. */
export type SheetInput = z.input<typeof sheetSchema>;

export const drawSheetInputSchema = z.object({
  /** What to do differently this time. */
  note: z.string().trim().max(MAX_PICTURE_NOTE_LENGTH).optional(),
  sheet: sheetSchema,
});
export type DrawSheetInput = z.input<typeof drawSheetInputSchema>;

export const chooseSheetInputSchema = z.object({ bytes: chosenPictureSchema, sheet: sheetSchema });
export type ChooseSheetInput = z.input<typeof chooseSheetInputSchema>;

export const chooseFacePhotoInputSchema = z.object({
  bytes: chosenPictureSchema,
  characterId: characterIdSchema,
});
export type ChooseFacePhotoInput = z.input<typeof chooseFacePhotoInputSchema>;

export const chooseLookReferenceInputSchema = z.object({
  bytes: chosenPictureSchema,
  lookId: lookIdSchema,
});
export type ChooseLookReferenceInput = z.input<typeof chooseLookReferenceInputSchema>;

export const approvalInputSchema = z.object({
  /** The picture that the user looked at. */
  picture: pictureNameSchema,
  sheet: sheetSchema,
});
export type ApprovalInput = z.input<typeof approvalInputSchema>;

/** What only the user can do. Everything else about characters is a command. */
export interface CharactersApi {
  approveSheet: (input: ApprovalInput) => Promise<Problem | { ok: true }>;
  chooseFacePhoto: (input: ChooseFacePhotoInput) => Promise<Problem | { ok: true }>;
  chooseLookReference: (input: ChooseLookReferenceInput) => Promise<Problem | { ok: true }>;
  chooseSheet: (input: ChooseSheetInput) => Promise<Problem | { ok: true }>;
  startSheet: (input: DrawSheetInput) => Promise<Problem | { ok: true }>;
}
