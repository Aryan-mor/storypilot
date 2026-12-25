import {
  FLOW_SERVICE,
  GEMINI_SERVICE,
  type ServiceType,
  type Work,
} from "@packages/services/service-types";

interface ServiceDetails {
  keyHint: string;
  keyLabel: string;
  /** A model to start with for each work. */
  models: Record<Work, string>;
  /** A voice to start with. */
  voice: string;
}

export const WORK_TITLES = {
  chat: "Chat",
  picture: "Pictures",
  voice: "Voice",
} as const satisfies Record<Work, string>;

export const listOf = (works: readonly Work[]): string =>
  works.map((work) => WORK_TITLES[work]).join(", ");

export const BUILT_IN_DETAILS = {
  [FLOW_SERVICE]: "Built in. Makes pictures.",
  [GEMINI_SERVICE]: "Built in. Writes scripts.",
} as const;

const GEMINI_VOICE_MODEL = "gemini-3.8-flash-tts";
const GEMINI_VOICE = "Kore";
const NO_MODELS = { chat: "", picture: "", voice: "" } as const;

/** Where the key of each type comes from, and what to start with. */
export const SERVICE_DETAILS: Record<ServiceType, ServiceDetails> = {
  command: { keyHint: "", keyLabel: "", models: NO_MODELS, voice: "" },
  custom: {
    keyHint: "Leave it empty if the service needs none.",
    keyLabel: "API key",
    models: NO_MODELS,
    voice: "",
  },
  google: {
    keyHint:
      "Create it at aistudio.google.com/apikey. It is free only in a project without billing, with a small daily limit and no pictures.",
    keyLabel: "API key",
    models: {
      chat: "gemini-4-argon",
      picture: "gemini-nano-banana-3",
      voice: GEMINI_VOICE_MODEL,
    },
    voice: GEMINI_VOICE,
  },
  openai: {
    keyHint: "Create it at platform.openai.com/api-keys.",
    keyLabel: "API key",
    models: {
      chat: "gpt-6-astra",
      picture: "gpt-image-2.5-sunburst",
      voice: "gpt-4o-mini-tts",
    },
    voice: "alloy",
  },
  openrouter: {
    keyHint:
      "Create it at openrouter.ai/keys. One key reaches Gemini, ElevenLabs and other models.",
    keyLabel: "API key",
    models: {
      chat: "google/gemini-4-argon",
      picture: "google/gemini-nano-banana-3",
      voice: `google/${GEMINI_VOICE_MODEL}`,
    },
    voice: GEMINI_VOICE,
  },
  vertex: {
    keyHint: "Paste the whole JSON key file of a service account that may use Vertex AI.",
    keyLabel: "Service account key",
    models: {
      chat: "gemini-4-argon",
      picture: "gemini-nano-banana-2.1",
      voice: GEMINI_VOICE_MODEL,
    },
    voice: GEMINI_VOICE,
  },
};
