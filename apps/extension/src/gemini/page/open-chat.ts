import { findOne, isTrueSoon, isVisible } from "../../page/dom";
import { PageProblem } from "../../page/page-problem";
import { toSitePath } from "../../page/site-path";
import { NEW_CHAT_PATH } from "../gemini-messages";
import { missing } from "./gemini-site";
import { SELECTORS } from "./selectors";

const TIMEOUT_MS = 30_000;

const isSignedOut = (): boolean => {
  const button = findOne(SELECTORS.signIn);
  return button !== null && isVisible(button);
};

/** Gemini also shows a prompt box to someone who is not signed in. */
export const checkSignedIn = (): void => {
  if (isSignedOut()) {
    throw new PageProblem(
      "Sign in to Gemini in the StoryPilot tab of Chrome, then try again.",
      false,
      null,
    );
  }
};

/**
 * Gemini goes to a new chat by itself when the old one is gone. An old chat can also hold only a
 * message, when no answer came.
 */
const isChatReady = (): boolean =>
  findOne(SELECTORS.promptBox) !== null &&
  (toSitePath(location.pathname) === NEW_CHAT_PATH ||
    findOne(`${SELECTORS.query}, ${SELECTORS.response}`) !== null);

/** Waits for the open chat, or for a new one. */
export const openChat = async (signal: AbortSignal): Promise<void> => {
  const isOpen = await isTrueSoon(() => isSignedOut() || isChatReady(), TIMEOUT_MS, signal);
  checkSignedIn();
  if (!isOpen) {
    throw missing("the chat");
  }
};
