import { z } from "zod";
import { MAX_PICTURE_NOTE_LENGTH } from "@packages/core/pictures/picture-limits";
import type { Problem } from "@packages/core/problem";
import type { QueueState } from "@packages/core/storyboard/picture-queue";
import { ITEM_KINDS } from "@packages/core/storyboard/storyboard";
import { characterIdSchema, lookIdSchema } from "@packages/db/characters/character-id";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import { scriptPlaceIdSchema, shotIdSchema } from "@packages/db/scripts/script-id";
import { chosenPictureSchema } from "./pictures";

export type { QueueState } from "@packages/core/storyboard/picture-queue";

const itemIdSchema = z.union([scriptPlaceIdSchema, shotIdSchema]);

export const drawInputSchema = z.object({
  episodeId: episodeIdSchema,
  /** Draws this picture again. Without it, everything that is missing and ready is drawn. */
  itemId: itemIdSchema.optional(),
  /** Draws what is missing of this kind only. */
  kind: z.enum(ITEM_KINDS).optional(),
  /** What to do differently when `itemId` is drawn again. */
  note: z.string().trim().max(MAX_PICTURE_NOTE_LENGTH).optional(),
});
export type DrawInput = z.input<typeof drawInputSchema>;

export const choosePictureSchema = z.object({
  bytes: chosenPictureSchema,
  episodeId: episodeIdSchema,
  itemId: itemIdSchema,
});
export type ChoosePictureInput = z.input<typeof choosePictureSchema>;

export const pictureApprovalSchema = z.object({
  episodeId: episodeIdSchema,
  /** The pictures that the user looked at. */
  pictures: z.array(z.object({ itemId: itemIdSchema, picture: pictureNameSchema })).min(1),
});
export type PictureApproval = z.input<typeof pictureApprovalSchema>;

export const takeSheetSchema = z.object({
  characterId: characterIdSchema,
  episodeId: episodeIdSchema,
  /** Null for the character's own sheet. */
  lookId: lookIdSchema.nullable(),
  /** The new sheet that the user looked at. */
  picture: pictureNameSchema,
});
export type TakeSheetInput = z.input<typeof takeSheetSchema>;

export const takePlaceSchema = z.object({
  episodeId: episodeIdSchema,
  /** The place in the script. */
  itemId: scriptPlaceIdSchema,
  /** The new picture that the user looked at. */
  picture: pictureNameSchema,
});
export type TakePlaceInput = z.input<typeof takePlaceSchema>;

/** What only the user can do. Reading the pictures of an episode is a command. */
export interface StoryboardApi {
  approve: (input: PictureApproval) => Promise<Problem | { ok: true }>;
  choose: (input: ChoosePictureInput) => Promise<Problem | { ok: true }>;
  /** Forgets why the drawing paused, also a warning from Flow. */
  clear: () => Promise<void>;
  draw: (input: DrawInput) => Promise<Problem | { ok: true }>;
  /** Returns a function that stops listening. */
  onState: (onChange: (state: QueueState) => void) => () => void;
  read: () => Promise<QueueState>;
  stop: () => Promise<void>;
  /** Uses a newer picture of a place from the library, so its shots have to be drawn again. */
  takePlace: (input: TakePlaceInput) => Promise<Problem | { ok: true }>;
  /** Uses a newer character sheet of the library, so its shots have to be drawn again. */
  takeSheet: (input: TakeSheetInput) => Promise<Problem | { ok: true }>;
}
