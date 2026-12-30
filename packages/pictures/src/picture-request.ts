import { z } from "zod";
import { MAX_PROMPT_LENGTH } from "./picture-limits";
import { PICTURE_SHAPES, PICTURE_SIZES } from "./picture-options";

export const pictureRequestSchema = z.object({
  prompt: z.string().trim().min(1).max(MAX_PROMPT_LENGTH),
  shape: z.enum(PICTURE_SHAPES),
  size: z.enum(PICTURE_SIZES),
});
export type PictureRequest = z.infer<typeof pictureRequestSchema>;
