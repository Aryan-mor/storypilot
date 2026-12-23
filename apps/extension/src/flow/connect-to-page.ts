import { FLOW_PORT, flowPageMessageSchema } from "./flow-messages";

const RETRY_MS = 500;
const TIMEOUT_MS = 60_000;

const NOT_OPENED =
  "Flow did not open. Sign in to Flow in the StoryPilot tab of Chrome, then try again.";

/** Rejects when the page has no script yet, for example while it loads. */
const connect = (tabId: number): Promise<chrome.runtime.Port> =>
  new Promise((resolve, reject) => {
    const port = chrome.tabs.connect(tabId, { frameId: 0, name: FLOW_PORT });
    port.onDisconnect.addListener(() => {
      reject(new Error(chrome.runtime.lastError?.message));
    });
    port.onMessage.addListener((message: unknown) => {
      if (flowPageMessageSchema.safeParse(message).data?.type === "ready") {
        resolve(port);
      }
    });
  });

/** Waits until the script inside the Flow page answers. */
export const connectToPage = async (
  tabId: number,
  signal: AbortSignal,
): Promise<chrome.runtime.Port> => {
  const deadline = Date.now() + TIMEOUT_MS;
  while (Date.now() < deadline) {
    signal.throwIfAborted();
    const port = await connect(tabId).catch(() => undefined);
    if (port) {
      return port;
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
  }
  throw new Error(NOT_OPENED);
};
