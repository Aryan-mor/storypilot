import { hex32Schema } from "@packages/protocol/messages";

const SECRET_KEY = "appSecret";

/** Scripts inside web pages must not read the secret. Chrome allows that by default. */
export const protectSecret = (): Promise<void> =>
  chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });

export const readSecret = async (): Promise<string | undefined> => {
  const stored = await chrome.storage.local.get(SECRET_KEY);
  return hex32Schema.safeParse(stored[SECRET_KEY]).data;
};

export const writeSecret = (secret: string): Promise<void> =>
  chrome.storage.local.set({ [SECRET_KEY]: secret });

export const removeSecret = (): Promise<void> => chrome.storage.local.remove(SECRET_KEY);
