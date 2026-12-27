import { findAll, findOne, isTrueSoon, pause, waitFor } from "../../page/dom";
import { PageProblem } from "../../page/page-problem";
import { hasSameLines, pasteText } from "../../page/write-text";
import { missing, need } from "./gemini-site";
import { checkSignedIn } from "./open-chat";
import { SELECTORS } from "./selectors";

const READY_TIMEOUT_MS = 5000;
const SENT_TIMEOUT_MS = 20_000;

const promptBox = (): HTMLElement => need(SELECTORS.promptBox, "the prompt box");

const sendButton = (): HTMLButtonElement | undefined => {
  const button = findOne(SELECTORS.send);
  return button instanceof HTMLButtonElement && !button.disabled ? button : undefined;
};

/** The message and its answer. The marker keeps older messages, which can load late, apart. */
export const findExchange = (marker: string): HTMLElement | null | undefined =>
  findAll(SELECTORS.query).find((query) => query.textContent.includes(marker))?.parentElement;

/** Sends the message once. It is never sent again, because it may have arrived after all. */
export const sendMessage = async (
  prompt: string,
  marker: string,
  { commit, signal }: { commit: () => void; signal: AbortSignal },
): Promise<void> => {
  const message = `${marker}\n\n${prompt}`;
  // Gemini's editor joins the lines of typed text and drops lines of one character.
  if (!(await pasteText(promptBox, message, signal))) {
    throw missing("a prompt box that takes the whole message");
  }
  await pause(signal);
  const isReady = (): boolean =>
    sendButton() !== undefined && hasSameLines(promptBox().innerText, message);
  if (!(await isTrueSoon(isReady, READY_TIMEOUT_MS, signal))) {
    throw missing("the Send button");
  }
  // The Sign in button can appear after the prompt box.
  checkSignedIn();
  commit();
  sendButton()?.click();
  if (!(await waitFor(() => findExchange(marker), SENT_TIMEOUT_MS, signal))) {
    throw new PageProblem(
      "StoryPilot pressed Send, but the message did not appear. Look in Gemini before you try again.",
    );
  }
};
