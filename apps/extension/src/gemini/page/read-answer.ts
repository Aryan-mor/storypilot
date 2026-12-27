import { findAll, findOne, pause, textOf, waitFor } from "../../page/dom";
import { PageProblem } from "../../page/page-problem";
import { findWarning } from "../../page/warnings";
import { SELECTORS, TEXTS } from "./selectors";

const CODE_TIMEOUT_MS = 5000;
const EXCERPT_LENGTH = 300;

const longest = (texts: readonly string[]): string =>
  texts.reduce((best, text) => (text.length > best.length ? text : best), "");

const showCode = async (answer: Element, signal: AbortSignal): Promise<void> => {
  for (const tab of findAll(SELECTORS.tab, answer)) {
    if (textOf(tab) === TEXTS.codeTab) {
      await pause(signal);
      tab.click();
    }
  }
};

const readableText = (answer: Element): string => {
  const copy = answer.cloneNode(true);
  if (!(copy instanceof Element)) {
    return "";
  }
  for (const button of findAll("button", copy)) {
    button.remove();
  }
  return textOf(copy);
};

const toProblem = (answer: Element): PageProblem => {
  const text = readableText(answer).slice(0, EXCERPT_LENGTH);
  return new PageProblem(
    `Gemini did not answer in the form StoryPilot asked for. It said: ${text || "nothing"}`,
    findWarning([text]) !== undefined,
  );
};

/** The text of the code block in the answer. */
export const readAnswer = async (answer: Element, signal: AbortSignal): Promise<string> => {
  if (!findOne(SELECTORS.code, answer)) {
    throw toProblem(answer);
  }
  await showCode(answer, signal);
  const findCode = (): string | undefined =>
    longest(findAll(SELECTORS.code, answer).map(textOf)) || undefined;
  const code = await waitFor(findCode, CODE_TIMEOUT_MS, signal);
  if (code === undefined) {
    throw toProblem(answer);
  }
  return code;
};
