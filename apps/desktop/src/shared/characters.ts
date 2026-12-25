import { z } from "zod";
import { MAX_PICTURE_NOTE_LENGTH } from "@packages/core/pictures/picture-limits";
import type { Problem } from "@packages/core/problem";
import { characterIdSchema } from "@packages/db/characters/character-id";
import { SHEET_KINDS } from "@packages/db/characters/sheet-kinds";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";

export const sheetInputSchema = z.object({
  characterId: characterIdSchema,
  kind: z.enum(SHEET_KINDS),
});
export const drawSheetInputSchema = z.object({
  ...sheetInputSchema.shape,
  /** What to do differently this time. */
  note: z.string().trim().max(MAX_PICTURE_NOTE_LENGTH).optional(),
});
export type DrawSheetInput = z.input<typeof drawSheetInputSchema>;

export const approvalInputSchema = z.object({
  ...sheetInputSchema.shape,
  /** The picture that the user looked at. */
  picture: pictureNameSchema,
});
export type ApprovalInput = z.input<typeof approvalInputSchema>;

/** What only the user can do. Everything else about characters is a command. */
export interface CharactersApi {
  approveSheet: (input: ApprovalInput) => Promise<Problem | { ok: true }>;
  startSheet: (input: DrawSheetInput) => Promise<Problem | { ok: true }>;
}
