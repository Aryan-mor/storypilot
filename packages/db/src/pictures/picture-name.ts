import { z } from "zod";

/** The name of a file in the app's pictures folder. It has no folders, so it cannot lead elsewhere. */
export const pictureNameSchema = z
  .string()
  .regex(/^[0-9a-f-]{36}\.(?:jpg|png|webp)$/)
  .brand<"PictureName">();
export type PictureName = z.infer<typeof pictureNameSchema>;
