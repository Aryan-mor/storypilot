import { z } from "zod";

const RETRY_MS = 500;
const TIMEOUT_MS = 60_000;

/** The first message of a script inside a page, once it listens. */
export const pageReadySchema = z.object({ type: z.literal("ready") });

/** Rejects when the page has no script yet, for example while it loads. */
const connect = (tabId: number, name: string): Promise<chrome.runtime.Port> =>
  new Promise((resolve, reject) => {
    const port = chrome.tabs.connect(tabId, { frameId: 0, name });
    port.onDisconnect.addListener(() => {
      reject(new Error(chrome.runtime.lastError?.message));
    });
    port.onMessage.addListener((message: unknown) => {
      if (pageReadySchema.safeParse(message).success) {
        resolve(port);
      }
    });
  });

/** Waits until the script inside the page answers. */
export const connectToPage = async (
  tabId: number,
  portName: string,
  signal: AbortSignal,
): Promise<chrome.runtime.Port | undefined> => {
  const deadline = Date.now() + TIMEOUT_MS;
  while (Date.now() < deadline) {
    signal.throwIfAborted();
    const port = await connect(tabId, portName).catch(() => undefined);
    if (port) {
      return port;
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
  }
  return undefined;
};
