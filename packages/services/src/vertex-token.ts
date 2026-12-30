import { JWT } from "google-auth-library";
import { TEST_TIMEOUT_MS } from "./connection-result";
import { readServiceAccount } from "./service-account";

const VERTEX_SCOPE = "https://www.googleapis.com/auth/cloud-platform";

/** An access token for the service account, or undefined when the key file cannot be read. */
export const vertexAccessToken = async (secret: string): Promise<string | undefined> => {
  const account = readServiceAccount(secret);
  if (!account) {
    return undefined;
  }
  const jwt = new JWT({ email: account.email, key: account.key, scopes: [VERTEX_SCOPE] });
  const timeout = AbortSignal.timeout(TEST_TIMEOUT_MS);
  const credentials = await Promise.race([
    jwt.authorize(),
    new Promise<never>((_resolve, reject) => {
      timeout.addEventListener("abort", () => {
        reject(timeout.reason instanceof Error ? timeout.reason : new Error("Timed out"));
      });
    }),
  ]);
  return credentials.access_token ?? undefined;
};
