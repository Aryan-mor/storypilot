import { voiceSettingsSchema, type VoiceSettings } from "@packages/voice/settings";
import type { VoiceDetails, VoiceInput } from "../../shared/voice";

const baseUrlOf = (settings: VoiceSettings): string =>
  settings.service === "custom" ? settings.baseUrl : "";

export const toVoiceDetails = (settings: VoiceSettings): VoiceDetails => ({
  baseUrl: baseUrlOf(settings),
  modelId: settings.modelId,
  service: settings.service,
  voice: settings.voice,
});

/** A saved key goes only to the service and address it was saved for. */
const savedSecretFor = (input: VoiceInput, saved: undefined | VoiceSettings): string => {
  const isSameService = saved?.service === input.service;
  return isSameService && (input.service !== "custom" || baseUrlOf(saved) === input.baseUrl)
    ? saved.secret
    : "";
};

/** Checks the form, filling in the saved key when the user left it empty. */
export const checkVoiceInput = (input: VoiceInput, saved: undefined | VoiceSettings) =>
  voiceSettingsSchema.safeParse({
    ...input,
    secret: input.secret.trim() || savedSecretFor(input, saved),
  });
