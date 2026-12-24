import type { PictureFile } from "@packages/protocol/files";
import { PICTURE_EXTENSIONS } from "@packages/protocol/picture-options";
import { findAll, findOne, isTrueSoon } from "../../page/dom";
import { PageProblem } from "../../page/page-problem";
import { paste, withoutSpaces, writeText } from "../../page/write-text";
import { missing, need } from "./flow-site";
import { SELECTORS } from "./selectors";

const CHANGE_TIMEOUT_MS = 5000;
const UPLOAD_TIMEOUT_MS = 60_000;

const promptBox = (): HTMLElement => need(SELECTORS.promptBox, "the prompt box");

const loadedReferences = (): number =>
  findAll(SELECTORS.reference).filter(
    (image) => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0,
  ).length;

/** The agent would answer in a chat instead of making exactly the picture that was asked for. */
export const turnAgentOff = async (signal: AbortSignal): Promise<void> => {
  const isOn = (): boolean => findOne(SELECTORS.flowAgent)?.ariaPressed === "true";
  if (!isOn()) {
    return;
  }
  need(SELECTORS.flowAgent, "the Flow Agent switch").click();
  if (!(await isTrueSoon(() => !isOn(), CHANGE_TIMEOUT_MS, signal))) {
    throw new PageProblem("Turn off Flow Agent in the StoryPilot tab, then try again.");
  }
};

/** Removes the text and the reference pictures that an earlier picture left. */
export const clearComposer = async (signal: AbortSignal): Promise<void> => {
  findOne(SELECTORS.clearPrompt)?.click();
  const isEmpty = (): boolean =>
    withoutSpaces(promptBox().textContent) === "" && findAll(SELECTORS.reference).length === 0;
  if (!(await isTrueSoon(isEmpty, CHANGE_TIMEOUT_MS, signal))) {
    throw new PageProblem("Clear the prompt in the StoryPilot tab, then try again.");
  }
};

/** Flow silently ignores a file whose name has no extension. */
const pasteFile = ({ bytes, mediaType }: PictureFile, title: string): void => {
  const name = `${title}.${PICTURE_EXTENSIONS[mediaType]}`;
  const clipboardData = new DataTransfer();
  clipboardData.items.add(new File([bytes], name, { type: mediaType }));
  const box = promptBox();
  box.focus();
  paste(box, clipboardData);
};

/** Adds the pictures one at a time, because their order matters to the prompt. */
export const addReferences = async (
  files: readonly PictureFile[],
  signal: AbortSignal,
): Promise<void> => {
  for (const [index, file] of files.entries()) {
    pasteFile(file, `storypilot-reference-${index + 1}`);
    const isAdded = (): boolean => loadedReferences() === index + 1;
    if (!(await isTrueSoon(isAdded, UPLOAD_TIMEOUT_MS, signal))) {
      throw new PageProblem(`Flow did not take reference picture ${index + 1}.`);
    }
  }
};

export const writePrompt = async (prompt: string, signal: AbortSignal): Promise<void> => {
  if (!(await writeText(promptBox, prompt, signal))) {
    throw missing("a prompt box that takes text");
  }
};

/** The last look before the button is pressed. */
export const checkComposer = async (
  prompt: string,
  references: number,
  signal: AbortSignal,
): Promise<void> => {
  const isReady = (): boolean => {
    const button = findOne(SELECTORS.generate);
    return (
      button instanceof HTMLButtonElement &&
      !button.disabled &&
      button.ariaDisabled !== "true" &&
      loadedReferences() === references &&
      withoutSpaces(promptBox().textContent) === withoutSpaces(prompt)
    );
  };
  if (!(await isTrueSoon(isReady, CHANGE_TIMEOUT_MS, signal))) {
    throw new PageProblem("Flow changed the prompt or its pictures while they were added.");
  }
};
