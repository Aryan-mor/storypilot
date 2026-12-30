import { z } from "zod";
import type { ConnectionTestResult } from "@packages/services/connection-result";
import type { SERVICE_TYPES } from "@packages/services/service-types";
import { pluginFormInputSchema, serviceInputSchema } from "./services";

export type { ConnectionTestResult } from "@packages/services/connection-result";

export const POSTIZ_CONNECTION_ID = "postiz";

/** What the UI may ask to test. Secrets stay in the main process after this parse. */
export const connectionTestInputSchema = z.discriminatedUnion("kind", [
  z.object({ id: z.string().min(1), kind: z.literal("saved") }),
  z.object({ input: serviceInputSchema, kind: z.literal("draft") }),
  z.object({
    kind: z.literal("plugin"),
    pluginId: z.string().min(1),
    values: pluginFormInputSchema.optional(),
  }),
  z.object({
    input: z.object({ address: z.string(), key: z.string() }).optional(),
    kind: z.literal("postiz"),
  }),
]);
export type ConnectionTestInput = z.infer<typeof connectionTestInputSchema>;

export interface ListedConnection {
  id: string;
  kind: (typeof SERVICE_TYPES)[number] | "gemini" | "flow" | "plugin" | "postiz";
  name: string;
}

/** Not a command: testing does not change saved data, and adding a service is never a command. */
export interface ConnectionTestApi {
  test: (input: ConnectionTestInput) => Promise<ConnectionTestResult>;
}
