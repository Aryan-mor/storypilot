import type { SpeechModel } from "ai";
import {
  createGoogleProvider,
  createOpenAiProvider,
  createVertexProvider,
  OPENROUTER_URL,
} from "@packages/services/providers";
import type { VoiceSettings } from "./settings";

export const createSpeechModel = (settings: VoiceSettings): SpeechModel => {
  const { modelId, secret } = settings;
  switch (settings.service) {
    case "custom": {
      return createOpenAiProvider(secret, settings.baseUrl).speech(modelId);
    }
    case "google": {
      return createGoogleProvider(secret).speech(modelId);
    }
    case "openai": {
      return createOpenAiProvider(secret).speech(modelId);
    }
    case "openrouter": {
      return createOpenAiProvider(secret, OPENROUTER_URL).speech(modelId);
    }
    case "vertex": {
      return createVertexProvider(secret).speech(modelId);
    }
  }
};
