import type { PictureShape } from "@packages/protocol/picture-options";
import type { PictureRequest } from "@packages/protocol/pictures";
import { findAll, findOne, isTrueSoon, isVisible, pause, textOf, waitFor } from "../../page/dom";
import { PageProblem } from "../../page/page-problem";
import { missing, need } from "./flow-site";
import { SELECTORS, TEXTS } from "./selectors";

const TIMEOUT_MS = 5000;

const isOpen = (): boolean => findOne(SELECTORS.aspectRatio) !== null;

const toggleSettings = async (shouldBeOpen: boolean, signal: AbortSignal): Promise<void> => {
  if (isOpen() === shouldBeOpen) {
    return;
  }
  await pause(signal);
  need(SELECTORS.settings, "the picture settings").click();
  if (!(await isTrueSoon(() => isOpen() === shouldBeOpen, TIMEOUT_MS, signal))) {
    throw missing("the picture settings");
  }
};

const findChoice = (matches: (text: string) => boolean): HTMLElement | undefined =>
  findAll(SELECTORS.settingChoice).find((choice) => isVisible(choice) && matches(textOf(choice)));

const choose = async (
  what: string,
  matches: (text: string) => boolean,
  signal: AbortSignal,
): Promise<void> => {
  const isChosen = (): boolean => findChoice(matches)?.ariaChecked === "true";
  const choice = await waitFor(() => findChoice(matches), TIMEOUT_MS, signal);
  if (!choice) {
    throw missing(`the setting ${what}`);
  }
  if (!isChosen()) {
    await pause(signal);
    findChoice(matches)?.click();
  }
  if (!(await isTrueSoon(isChosen, TIMEOUT_MS, signal))) {
    throw missing(`the setting ${what}`);
  }
};

const isShape = (shape: PictureShape): boolean =>
  findOne(SELECTORS.aspectRatio)?.ariaLabel === `Aspect ratio: ${shape}`;

const chooseShape = async (shape: PictureShape, signal: AbortSignal): Promise<void> => {
  if (isShape(shape)) {
    return;
  }
  await pause(signal);
  need(SELECTORS.aspectRatio, "the shape").click();
  const findOption = (): HTMLElement | undefined =>
    findAll(SELECTORS.ratioOption).find((option) => textOf(option).startsWith(`${shape} `));
  await waitFor(findOption, TIMEOUT_MS, signal);
  await pause(signal);
  findOption()?.click();
  if (!(await isTrueSoon(() => isShape(shape), TIMEOUT_MS, signal))) {
    throw missing(`the shape ${shape}`);
  }
};

const readCost = (): string | undefined =>
  findAll(SELECTORS.openPane)
    .map((pane) => TEXTS.cost.exec(textOf(pane))?.[1])
    .find((cost) => cost !== undefined);

const checkCost = (): void => {
  const cost = readCost();
  if (cost === undefined) {
    throw missing("the price of the picture");
  }
  if (cost !== "0") {
    throw new PageProblem(
      `Flow wants ${cost} credits for this picture, so StoryPilot stopped.`,
      false,
      null,
    );
  }
};

/** Sets everything that decides how the picture looks. Runs last, because a reference can change it. */
export const applySettings = async (
  { shape, size }: PictureRequest,
  signal: AbortSignal,
): Promise<void> => {
  await toggleSettings(true, signal);
  await choose("Image", (text) => text.endsWith("Image"), signal);
  if (!textOf(need(SELECTORS.settings, "the picture settings")).includes(TEXTS.model)) {
    throw new PageProblem(
      `Choose ${TEXTS.model} in the StoryPilot tab, then try again.`,
      false,
      null,
    );
  }
  await chooseShape(shape, signal);
  await toggleSettings(true, signal);
  await choose(size, (text) => text.toLowerCase() === size, signal);
  await choose("x1", (text) => text === "x1", signal);
  checkCost();
  await toggleSettings(false, signal);
};
