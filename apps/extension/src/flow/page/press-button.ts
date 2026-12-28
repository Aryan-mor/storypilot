import { findAll, findOne, isVisible, wait } from "../../page/dom";
import { clickResultSchema, type DebuggerRequest } from "../flow-messages";
import { SELECTORS, TEXTS } from "./selectors";

const SCROLL_SETTLE_MS = 100;
/** For Chrome's bar about the debugger to take its place. */
const BAR_SETTLE_MS = 700;

const isEnabled = (button: HTMLElement): boolean =>
  button instanceof HTMLButtonElement && !button.disabled && button.ariaDisabled !== "true";

const generateButton = (): HTMLButtonElement | undefined => {
  const button = findOne(SELECTORS.generate);
  return button instanceof HTMLButtonElement && isEnabled(button) ? button : undefined;
};

/** The Retry button of the failed tile, which is the newest one. */
const retryButton = (): HTMLButtonElement | undefined =>
  findAll("button")
    .filter((button) => button instanceof HTMLButtonElement)
    .find(
      (button) =>
        isEnabled(button) &&
        isVisible(button) &&
        TEXTS.retry.test(`${button.ariaLabel ?? ""} ${button.textContent}`),
    );

const ask = async (request: DebuggerRequest): Promise<boolean> => {
  const answer: unknown = await chrome.runtime.sendMessage(request).catch(() => undefined);
  return clickResultSchema.safeParse(answer).data?.ok === true;
};

/** The middle of a button, when a click there would reach it. */
const pointOn = (button: HTMLElement): { x: number; y: number } | undefined => {
  const box = button.getBoundingClientRect();
  const point = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  return button.contains(document.elementFromPoint(point.x, point.y)) ? point : undefined;
};

/** Measures only once the debugger's bar is there, or the click would land beside the button. */
const clickForReal = async (button: HTMLElement): Promise<boolean> => {
  if (!(await ask({ type: "holdDebugger" }))) {
    return false;
  }
  await wait(BAR_SETTLE_MS);
  button.scrollIntoView({ block: "center", inline: "center" });
  await wait(SCROLL_SETTLE_MS);
  const point = pointOn(button);
  if (!point) {
    await ask({ type: "releaseDebugger" });
    return false;
  }
  return ask({ type: "clickAt", ...point });
};

export type PressResult = "clicked" | "missing" | "scriptClicked";

/**
 * Presses a Flow button through the background worker's debugger click. When that did not work,
 * a plain script click is tried, although Flow usually ignores those.
 */
const press = async (button: HTMLButtonElement | undefined): Promise<PressResult> => {
  if (!button) {
    return "missing";
  }
  if (await clickForReal(button).catch(() => false)) {
    return "clicked";
  }
  button.click();
  return "scriptClicked";
};

export const pressGenerate = (): Promise<PressResult> => press(generateButton());

export const pressRetry = (): Promise<PressResult> => press(retryButton());
