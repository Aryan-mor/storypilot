import { LINK_STATE_KEY, LINK_STATES, type LinkState, type PairProblem } from "../link/link-state";
import type { PopupMessage } from "../link/popup-messages";

const send = <Answer>(message: PopupMessage): Promise<Answer> =>
  chrome.runtime.sendMessage<PopupMessage, Answer>(message);

export const askToConnect = (): Promise<void> => send({ type: "connect" });

/** Chrome turns an undefined answer into null. */
export const askToPair = (code: string): Promise<null | PairProblem> =>
  send({ code, type: "pair" });

const toLinkState = (value: unknown): LinkState | undefined =>
  LINK_STATES.find((state) => state === value);

export const readLinkState = async (): Promise<LinkState | undefined> => {
  const stored = await chrome.storage.session.get(LINK_STATE_KEY);
  return toLinkState(stored[LINK_STATE_KEY]);
};

/** Returns a function that stops watching. */
export const watchLinkState = (onChange: (state: LinkState | undefined) => void): (() => void) => {
  const listener = (changes: Record<string, chrome.storage.StorageChange>): void => {
    const change = changes[LINK_STATE_KEY];
    if (change) {
      onChange(toLinkState(change.newValue));
    }
  };
  chrome.storage.session.onChanged.addListener(listener);
  return () => {
    chrome.storage.session.onChanged.removeListener(listener);
  };
};
