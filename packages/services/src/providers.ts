import { createGoogle } from "@ai-sdk/google";
import { createGoogleVertex } from "@ai-sdk/google-vertex";
import { createOpenAI } from "@ai-sdk/openai";
import { JWT } from "google-auth-library";
import { readServiceAccount } from "./service-account";

export const OPENROUTER_URL = "https://openrouter.ai/api/v1";
/** The newest Gemini models answer only here. */
const VERTEX_LOCATION = "global";
// Given always, so that an environment variable cannot send a saved key to another place.
const OPENAI_URL = "https://api.openai.com/v1";
const VERTEX_SCOPE = "https://www.googleapis.com/auth/cloud-platform";

export const createGoogleProvider = (secret: string) => createGoogle({ apiKey: secret });

/** Without an address, the requests go to OpenAI itself. */
export const createOpenAiProvider = (secret: string, baseUrl = OPENAI_URL) =>
  createOpenAI({ apiKey: secret, baseURL: baseUrl });

export const createVertexProvider = (secret: string) => {
  const account = readServiceAccount(secret);
  if (!account) {
    throw new Error("The Vertex key is not a service account file");
  }
  const { email, key, project } = account;
  return createGoogleVertex({
    // Empty, or a key from the environment would be used instead of the service account.
    apiKey: "",
    googleAuthOptions: { authClient: new JWT({ email, key, scopes: [VERTEX_SCOPE] }) },
    location: VERTEX_LOCATION,
    project,
  });
};
