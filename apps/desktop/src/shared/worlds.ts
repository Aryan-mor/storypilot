import { z } from "zod";
import { MAX_PICTURE_NOTE_LENGTH } from "@packages/core/pictures/picture-limits";
import type { Problem } from "@packages/core/problem";
import { ownKindIdSchema } from "@packages/db/worlds/world-id";
import { chosenPictureSchema } from "./pictures";

export const chooseOutfitInputSchema = z.object({
  bytes: chosenPictureSchema,
  kindId: ownKindIdSchema,
});
export type ChooseOutfitInput = z.input<typeof chooseOutfitInputSchema>;

export const drawOutfitInputSchema = z.object({
  kindId: ownKindIdSchema,
  /** What to do differently this time. */
  note: z.string().trim().max(MAX_PICTURE_NOTE_LENGTH).optional(),
});
export type DrawOutfitInput = z.input<typeof drawOutfitInputSchema>;

/** The outfit pictures of the user's kinds. Everything else about worlds is a command. */
export interface WorldsApi {
  chooseOutfit: (input: ChooseOutfitInput) => Promise<Problem | { ok: true }>;
  drawOutfit: (input: DrawOutfitInput) => Promise<Problem | { ok: true }>;
}
