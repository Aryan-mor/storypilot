import { findAll, findOne, isVisible, wait } from "../../page/dom";
import { clickRequestSchema, clickResultSchema } from "../flow-messages";
import { SELECTORS, TEXTS } from "./selectors";

const SCROLL_SETTLE_MS = 100;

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

const clickForReal = async (button: HTMLElement): Promise<boolean> => {
  button.scrollIntoView({ block: "center", inline: "center" });
  await wait(SCROLL_SETTLE_MS);
  const box = button.getBoundingClientRect();
  if (box.width <= 0 || box.height <= 0) {
    return false;
  }
  const request = clickRequestSchema.parse({
    type: "clickAt",
    x: box.left + box.width / 2,
    y: box.top + box.height / 2,
  });
  const answer: unknown = await chrome.runtime.sendMessage(request).catch(() => undefined);
  return clickResultSchema.safeParse(answer).data?.ok === true;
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
