import type { VoiceService } from "@packages/voice/services";

interface ServiceDetails {
  keyHint: string;
  keyLabel: string;
  modelId: string;
  title: string;
  voice: string;
}

const GEMINI_MODEL = "gemini-3.8-flash-tts";
const GEMINI_VOICE = "Kore";

/** The name of each service, where its key comes from, and a model to start with. */
export const SERVICE_DETAILS: Record<VoiceService, ServiceDetails> = {
  custom: {
    keyHint:
      "For any service with an OpenAI-style speech address. Leave the key empty if it needs none.",
    keyLabel: "API key",
    modelId: "",
    title: "Other service",
    voice: "",
  },
  google: {
    keyHint:
      "Create it at aistudio.google.com/apikey. It is free only in a project without billing, with a small daily limit.",
    keyLabel: "API key",
    modelId: GEMINI_MODEL,
    title: "Google AI Studio",
    voice: GEMINI_VOICE,
  },
  openai: {
    keyHint: "Create it at platform.openai.com/api-keys.",
    keyLabel: "API key",
    modelId: "gpt-4o-mini-tts",
    title: "OpenAI",
    voice: "alloy",
  },
  openrouter: {
    keyHint:
      "Create it at openrouter.ai/keys. One key reaches Gemini, ElevenLabs and other voices.",
    keyLabel: "API key",
    modelId: `google/${GEMINI_MODEL}`,
    title: "OpenRouter",
    voice: GEMINI_VOICE,
  },
  vertex: {
    keyHint: "Paste the whole JSON key file of a service account that may use Vertex AI.",
    keyLabel: "Service account key",
    modelId: GEMINI_MODEL,
    title: "Google Vertex AI",
    voice: GEMINI_VOICE,
  },
};
