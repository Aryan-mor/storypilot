import { z } from "zod";
import { flowProjectPathSchema } from "@packages/protocol/flow-project";
import { pictureReportSchema } from "@packages/protocol/pictures";
import { pageReadySchema } from "../tabs/connect-to-page";

export const FLOW_PORT = "flow";

/** What the script inside the Flow page tells the background worker. */
export const flowPageMessageSchema = z.discriminatedUnion("type", [
  pageReadySchema,
  z.object({ path: flowProjectPathSchema, type: z.literal("projectOpened") }),
  z.object({ type: z.literal("projectMissing") }),
  pictureReportSchema,
]);
export type FlowPageMessage = z.infer<typeof flowPageMessageSchema>;

/**
 * The script inside the Flow page asks the background worker for a click in its tab. The debugger is
 * held first, because Chrome's bar about it moves the page, and released by the click or without one.
 */
export const debuggerRequestSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("holdDebugger") }),
  z.object({ type: z.literal("releaseDebugger") }),
  z.object({ type: z.literal("clickAt"), x: z.number(), y: z.number() }),
]);
export type DebuggerRequest = z.infer<typeof debuggerRequestSchema>;

export const clickResultSchema = z.object({ ok: z.boolean() });
export type ClickResult = z.infer<typeof clickResultSchema>;
