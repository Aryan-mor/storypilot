import { z } from "zod";
import { pictureReportSchema } from "@packages/protocol/pictures";

export const FLOW_PORT = "flow";

export const projectPathSchema = z.string().regex(/^\/project\/[\w-]+$/);

/** What the script inside the Flow page tells the background worker. */
export const flowPageMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready") }),
  z.object({ path: projectPathSchema, type: z.literal("projectOpened") }),
  z.object({ type: z.literal("projectMissing") }),
  pictureReportSchema,
]);
export type FlowPageMessage = z.infer<typeof flowPageMessageSchema>;

/** The script inside the Flow page asks the background worker to click at a point in its tab. */
export const clickRequestSchema = z.object({
  type: z.literal("clickAt"),
  x: z.number(),
  y: z.number(),
});

export const clickResultSchema = z.object({ ok: z.boolean() });
export type ClickResult = z.infer<typeof clickResultSchema>;
