import { z } from "zod";
import { chatReportSchema } from "@packages/protocol/chat";
import { pageReadySchema } from "../tabs/connect-to-page";

export const GEMINI_PORT = "gemini";

/** Gemini shows an empty new chat here. */
export const NEW_CHAT_PATH = "/app";

/** What the script inside the Gemini page tells the background worker. */
export const geminiPageMessageSchema = z.discriminatedUnion("type", [
  pageReadySchema,
  chatReportSchema,
]);
export type GeminiPageMessage = z.infer<typeof geminiPageMessageSchema>;
