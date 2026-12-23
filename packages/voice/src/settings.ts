import { z } from "zod";
import { readServiceAccount } from "./service-account";

const LOCAL_HOSTS: readonly string[] = ["localhost", "127.0.0.1", "[::1]"];

const requiredText = (message: string) => z.string().trim().min(1, message);

const isPrivateAddress = (address: string): boolean => {
  const { hostname, protocol } = new URL(address);
  return protocol === "https:" || LOCAL_HOSTS.includes(hostname);
};

const voiceChoice = {
  modelId: requiredText("Enter a model"),
  voice: requiredText("Enter a voice"),
};

/** The service, model and key that speak the stories. `secret` must never reach the UI. */
export const voiceSettingsSchema = z.discriminatedUnion("service", [
  z.object({
    ...voiceChoice,
    secret: requiredText("Enter an API key"),
    service: z.enum(["google", "openrouter", "openai"]),
  }),
  z.object({
    ...voiceChoice,
    secret: z
      .string()
      .refine((json) => readServiceAccount(json) !== undefined, "Paste the whole JSON key file"),
    service: z.literal("vertex"),
  }),
  z.object({
    ...voiceChoice,
    baseUrl: z
      .url({ abort: true, error: "Enter a full address", protocol: /^https?$/ })
      .refine(isPrivateAddress, "Use https, except on this computer"),
    secret: z.string().trim(),
    service: z.literal("custom"),
  }),
]);
export type VoiceSettings = z.infer<typeof voiceSettingsSchema>;
