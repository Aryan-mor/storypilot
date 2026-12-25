import { geminiChatPathSchema, type GeminiChatPath } from "@packages/protocol/chat";
import { findOne, textOf, wait } from "../../page/dom";
import { readNoticeWarning } from "../../page/notice-warning";
import { PageProblem } from "../../page/page-problem";
import { toSitePath } from "../../page/site-path";
import { SELECTORS } from "./selectors";
import { findExchange } from "./send-message";

const POLL_MS = 500;
const TOTAL_TIMEOUT_MS = 15 * 60 * 1000;
/** How long Gemini may do nothing before StoryPilot stops waiting. */
const IDLE_TIMEOUT_MS = 60_000;

/** Waits until Gemini finished, and says which chat it is as soon as that is known. */
export const waitForAnswer = async (
  marker: string,
  onChat: (path: GeminiChatPath) => void,
  signal: AbortSignal,
): Promise<Element> => {
  const deadline = Date.now() + TOTAL_TIMEOUT_MS;
  let busyAt = Date.now();
  let isChatKnown = false;
  let lastText = "";

  while (Date.now() < deadline) {
    signal.throwIfAborted();
    const warning = readNoticeWarning("Gemini", SELECTORS.notice);
    if (warning) {
      throw warning;
    }
    const chat = geminiChatPathSchema.safeParse(toSitePath(location.pathname));
    if (!isChatKnown && chat.success) {
      isChatKnown = true;
      onChat(chat.data);
    }
    const isBusy = findOne(SELECTORS.stop) !== null;
    const exchange = findExchange(marker);
    const answer = exchange && findOne(SELECTORS.response, exchange);
    const text = answer ? textOf(answer) : "";
    const isStable = text === lastText;
    lastText = text;
    // Chrome looks only once a minute at a tab that is long hidden, so a new text counts too.
    if (isBusy || !isStable) {
      busyAt = Date.now();
    }
    if (answer && text !== "" && !isBusy && isStable && findOne(SELECTORS.copyAnswer, answer)) {
      return answer;
    }
    if (Date.now() - busyAt > IDLE_TIMEOUT_MS) {
      throw new PageProblem("Gemini stopped without an answer. Look in Gemini to see why.");
    }
    await wait(POLL_MS);
  }
  throw new PageProblem("Gemini did not finish in 15 minutes, so StoryPilot stopped waiting.");
};
