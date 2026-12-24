import { z } from "zod";
import type { Problem } from "@packages/core/problem";
import { characterIdSchema } from "@packages/db/characters/character-id";
import { SHEET_KINDS } from "@packages/db/characters/sheet-kinds";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";

export const sheetInputSchema = z.object({
  characterId: characterIdSchema,
  kind: z.enum(SHEET_KINDS),
});
export type SheetInput = z.input<typeof sheetInputSchema>;

export const approvalInputSchema = z.object({
  ...sheetInputSchema.shape,
  /** The picture that the user looked at. */
  picture: pictureNameSchema,
});
export type ApprovalInput = z.input<typeof approvalInputSchema>;

/** What only the user can do. Everything else about characters is a command. */
export interface CharactersApi {
  approveSheet: (input: ApprovalInput) => Promise<Problem | { ok: true }>;
  startSheet: (input: SheetInput) => Promise<Problem | { ok: true }>;
}
