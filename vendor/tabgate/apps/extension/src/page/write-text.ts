import { isTrueSoon, pause, wait } from "./dom";

/** The editor notices a selection a moment later. Text written before that is added or lost. */
const SELECTION_MS = 300;
const TIMEOUT_MS = 5000;

const linesOf = (text: string): string[] =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");

/** An editor changes empty lines and indents, so only the lines themselves can be compared. */
export const hasSameLines = (one: string, other: string): boolean =>
  linesOf(one).join("\n") === linesOf(other).join("\n");

/** An editor splits lines into paragraphs, so only the other characters can be compared. */
export const withoutSpaces = (text: string): string => text.replaceAll(/\s+/g, "");

interface Writing {
  findBox: () => HTMLElement;
  /** Puts the text in place of the selection. */
  insert: (box: HTMLElement) => void;
  isWritten: () => boolean;
}

const replaceText = async (
  { findBox, insert, isWritten }: Writing,
  signal: AbortSignal,
): Promise<boolean> => {
  await pause(signal);
  const box = findBox();
  box.focus();
  getSelection()?.selectAllChildren(box);
  await wait(SELECTION_MS);
  signal.throwIfAborted();
  insert(box);
  return isTrueSoon(isWritten, TIMEOUT_MS, signal);
};

/** Replaces the text of an editor as if it was typed. False when the editor did not take it. */
export const writeText = (
  findBox: () => HTMLElement,
  text: string,
  signal: AbortSignal,
): Promise<boolean> =>
  replaceText(
    {
      findBox,
      insert: () => {
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- the only way to edit that the editor notices
        document.execCommand("insertText", false, text);
      },
      isWritten: () => withoutSpaces(findBox().textContent) === withoutSpaces(text),
    },
    signal,
  );

/** Gives something to an editor as if the user pasted it. */
export const paste = (box: HTMLElement, clipboardData: DataTransfer): void => {
  box.dispatchEvent(
    new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }),
  );
};

/** Replaces the text of an editor by pasting. False when the editor did not keep every line. */
export const pasteText = (
  findBox: () => HTMLElement,
  text: string,
  signal: AbortSignal,
): Promise<boolean> =>
  replaceText(
    {
      findBox,
      insert: (box) => {
        const clipboardData = new DataTransfer();
        clipboardData.setData("text/plain", text);
        paste(box, clipboardData);
      },
      isWritten: () => hasSameLines(findBox().innerText, text),
    },
    signal,
  );
