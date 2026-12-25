import { z } from "zod";
import {
  apiKeySchema,
  baseUrlSchema,
  requiredText,
  vertexKeySchema,
} from "@packages/services/fields";

const voiceChoice = {
  modelId: requiredText("Enter a model"),
  voice: requiredText("Enter a voice"),
};

/** The service, model and key that speak the stories. `secret` must never reach the UI. */
export const voiceSettingsSchema = z.discriminatedUnion("service", [
  z.object({
    ...voiceChoice,
    secret: apiKeySchema,
    service: z.enum(["google", "openrouter", "openai"]),
  }),
  z.object({ ...voiceChoice, secret: vertexKeySchema, service: z.literal("vertex") }),
  z.object({
    ...voiceChoice,
    baseUrl: baseUrlSchema,
    secret: z.string().trim(),
    service: z.literal("custom"),
  }),
]);
export type VoiceSettings = z.infer<typeof voiceSettingsSchema>;
