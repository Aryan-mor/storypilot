import type { PictureFile } from "@packages/protocol/files";
import { findAll, findOne, isTrueSoon, pause } from "../../page/dom";
import { PageProblem } from "../../page/page-problem";
import { paste, withoutSpaces, writeText } from "../../page/write-text";
import { missing, need } from "./flow-site";
import { addFromProject, imageId } from "./project-assets";
import { referenceName } from "./reference-name";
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
  await pause(signal);
  need(SELECTORS.flowAgent, "the Flow Agent switch").click();
  if (!(await isTrueSoon(() => !isOn(), CHANGE_TIMEOUT_MS, signal))) {
    throw new PageProblem("Turn off Flow Agent in the StoryPilot tab, then try again.");
  }
};

/** Removes the text and the reference pictures that an earlier picture left. */
export const clearComposer = async (signal: AbortSignal): Promise<void> => {
  if (findOne(SELECTORS.clearPrompt)) {
    await pause(signal);
    findOne(SELECTORS.clearPrompt)?.click();
  }
  const isEmpty = (): boolean =>
    withoutSpaces(promptBox().textContent) === "" && findAll(SELECTORS.reference).length === 0;
  if (!(await isTrueSoon(isEmpty, CHANGE_TIMEOUT_MS, signal))) {
    throw new PageProblem("Clear the prompt in the StoryPilot tab, then try again.");
  }
};

const pasteFile = ({ bytes, mediaType }: PictureFile, name: string): void => {
  const clipboardData = new DataTransfer();
  clipboardData.items.add(new File([bytes], name, { type: mediaType }));
  const box = promptBox();
  box.focus();
  paste(box, clipboardData);
};

/**
 * Adds the pictures one at a time, because their order matters to the prompt. A picture that the
 * project already has is taken from there. Returns how many had to be uploaded.
 */
export const addReferences = async (
  files: readonly PictureFile[],
  signal: AbortSignal,
): Promise<number> => {
  const added = new Set<string>();
  let uploaded = 0;
  for (const [index, file] of files.entries()) {
    const name = await referenceName(file);
    // Flow may not take the same picture from the project twice.
    const picked = added.has(name) ? undefined : await addFromProject(name, signal);
    if (picked === undefined) {
      // An upload on top of a picture that Flow added after all would attach it twice.
      if (findAll(SELECTORS.reference).length > index) {
        throw new PageProblem(`Flow added reference picture ${index + 1} in an unexpected way.`);
      }
      await pause(signal);
      pasteFile(file, name);
      uploaded += 1;
    }
    added.add(name);
    const isAdded = (): boolean => loadedReferences() === index + 1;
    if (!(await isTrueSoon(isAdded, UPLOAD_TIMEOUT_MS, signal))) {
      throw new PageProblem(`Flow did not take reference picture ${index + 1}.`);
    }
    // The prompt names the references by their place, so a picked one must be the last.
    if (picked !== undefined && imageId(findAll(SELECTORS.reference).at(-1)) !== picked) {
      throw new PageProblem(`Flow added another picture than reference picture ${index + 1}.`);
    }
  }
  return uploaded;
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
