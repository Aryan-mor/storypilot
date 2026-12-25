import { z } from "zod";

export const SETBACKS = ["stuck", "wrongAccount"] as const;
export type Setback = (typeof SETBACKS)[number];

/** Sent by a page just before it fails, when the job can still be tried again. */
export const pageSetbackSchema = z.object({
  setback: z.enum(SETBACKS),
  type: z.literal("setback"),
});
export type PageSetback = z.infer<typeof pageSetbackSchema>;
