import { createGoogle } from "@ai-sdk/google";
import { createGoogleVertex } from "@ai-sdk/google-vertex";
import { createOpenAI } from "@ai-sdk/openai";
import type { SpeechModel } from "ai";
import { JWT } from "google-auth-library";
import { readServiceAccount } from "./service-account";
import type { VoiceSettings } from "./settings";

const OPENROUTER_URL = "https://openrouter.ai/api/v1";
/** Gemini 3.8 speech answers only here. */
const VERTEX_LOCATION = "global";
const VERTEX_SCOPE = "https://www.googleapis.com/auth/cloud-platform";

const vertexModel = (secret: string, modelId: string): SpeechModel => {
  const account = readServiceAccount(secret);
  if (!account) {
    throw new Error("The Vertex key is not a service account file");
  }
  const { email, key, project } = account;
  return createGoogleVertex({
    googleAuthOptions: { authClient: new JWT({ email, key, scopes: [VERTEX_SCOPE] }) },
    location: VERTEX_LOCATION,
    project,
  }).speech(modelId);
};

export const createSpeechModel = (settings: VoiceSettings): SpeechModel => {
  const { modelId, secret } = settings;
  switch (settings.service) {
    case "custom":
      return createOpenAI({ apiKey: secret, baseURL: settings.baseUrl }).speech(modelId);
    case "google":
      return createGoogle({ apiKey: secret }).speech(modelId);
    case "openai":
      return createOpenAI({ apiKey: secret }).speech(modelId);
    case "openrouter":
      return createOpenAI({ apiKey: secret, baseURL: OPENROUTER_URL }).speech(modelId);
    case "vertex":
      return vertexModel(secret, modelId);
  }
};
