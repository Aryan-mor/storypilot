import type { PictureFile } from "@packages/protocol/files";
import { PICTURE_EXTENSIONS } from "@packages/protocol/picture-options";
import { findAll, findOne, isTrueSoon, need } from "./dom";
import { FlowProblem, missing } from "./flow-problem";
import { SELECTORS } from "./selectors";

const CHANGE_TIMEOUT_MS = 5000;
const UPLOAD_TIMEOUT_MS = 60_000;

const promptBox = (): HTMLElement => need(SELECTORS.promptBox, "the prompt box");

const loadedReferences = (): number =>
  findAll(SELECTORS.reference).filter(
    (image) => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0,
  ).length;

/** Flow splits lines into paragraphs, so only the other characters can be compared. */
const withoutSpaces = (text: string): string => text.replaceAll(/\s+/g, "");

/** The agent would answer in a chat instead of making exactly the picture that was asked for. */
export const turnAgentOff = async (signal: AbortSignal): Promise<void> => {
  const isOn = (): boolean => findOne(SELECTORS.flowAgent)?.ariaPressed === "true";
  if (!isOn()) {
    return;
  }
  need(SELECTORS.flowAgent, "the Flow Agent switch").click();
  if (!(await isTrueSoon(() => !isOn(), CHANGE_TIMEOUT_MS, signal))) {
    throw new FlowProblem("Turn off Flow Agent in the StoryPilot tab, then try again.");
  }
};

/** Removes the text and the reference pictures that an earlier picture left. */
export const clearComposer = async (signal: AbortSignal): Promise<void> => {
  findOne(SELECTORS.clearPrompt)?.click();
  const isEmpty = (): boolean =>
    withoutSpaces(promptBox().textContent) === "" && findAll(SELECTORS.reference).length === 0;
  if (!(await isTrueSoon(isEmpty, CHANGE_TIMEOUT_MS, signal))) {
    throw new FlowProblem("Clear the prompt in the StoryPilot tab, then try again.");
  }
};

/** Flow silently ignores a file whose name has no extension. */
const pasteFile = ({ bytes, mediaType }: PictureFile, title: string): void => {
  const name = `${title}.${PICTURE_EXTENSIONS[mediaType]}`;
  const clipboardData = new DataTransfer();
  clipboardData.items.add(new File([bytes], name, { type: mediaType }));
  const box = promptBox();
  box.focus();
  box.dispatchEvent(
    new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }),
  );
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
      throw new FlowProblem(`Flow did not take reference picture ${index + 1}.`);
    }
  }
};

export const writePrompt = async (prompt: string, signal: AbortSignal): Promise<void> => {
  const box = promptBox();
  box.focus();
  getSelection()?.selectAllChildren(box);
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- the only way to edit that Flow's editor notices
  document.execCommand("insertText", false, prompt);
  const isWritten = (): boolean => withoutSpaces(promptBox().textContent) === withoutSpaces(prompt);
  if (!(await isTrueSoon(isWritten, CHANGE_TIMEOUT_MS, signal))) {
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
    throw new FlowProblem("Flow changed the prompt or its pictures while they were added.");
  }
};
