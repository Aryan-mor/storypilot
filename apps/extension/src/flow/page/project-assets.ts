import { findAll, findOne, isTrueSoon, pause, textOf, waitFor } from "../../page/dom";
import { pictureId } from "./picture-url";
import { SELECTORS, TEXTS } from "./selectors";

const TIMEOUT_MS = 5000;

const isOpen = (): boolean => findOne(SELECTORS.assetSearch) !== null;

const setOpen = async (shouldBeOpen: boolean, signal: AbortSignal): Promise<boolean> => {
  if (isOpen() !== shouldBeOpen) {
    await pause(signal);
    findOne(SELECTORS.addIngredients)?.click();
  }
  return isTrueSoon(() => isOpen() === shouldBeOpen, TIMEOUT_MS, signal);
};

/** Flow can reopen the list on another kind, such as Characters. */
const showAllKinds = async (signal: AbortSignal): Promise<void> => {
  await pause(signal);
  const all = findAll(SELECTORS.assetKind).find((kind) => textOf(kind) === TEXTS.allAssets);
  all?.closest<HTMLElement>('[role="tab"]')?.click();
};

const findAsset = (name: string): HTMLElement | undefined =>
  findAll(SELECTORS.asset).find((asset) => {
    const title = findOne(SELECTORS.assetName, asset);
    return title !== null && textOf(title) === name;
  });

export const imageId = (image: Element | null | undefined): string | undefined =>
  image instanceof HTMLImageElement ? pictureId(image.src) : undefined;

/** "Add to prompt" adds what the large preview shows, which follows the click a moment later. */
const isPreviewed = (asset: HTMLElement): boolean => {
  const id = imageId(asset.querySelector("img"));
  return (
    id !== undefined &&
    findAll(SELECTORS.assetPreview).some(
      (image) => !image.closest(SELECTORS.asset) && imageId(image) === id,
    )
  );
};

const search = async (name: string, signal: AbortSignal): Promise<HTMLElement | undefined> => {
  await showAllKinds(signal);
  await pause(signal);
  const box = findOne(SELECTORS.assetSearch);
  if (!(box instanceof HTMLInputElement)) {
    return undefined;
  }
  box.value = name;
  box.dispatchEvent(new Event("input", { bubbles: true }));
  // Sooner, "no assets" can still be about the list from before. The shortest pause is long enough.
  await pause(signal);
  const isEmpty = (): boolean =>
    findOne(SELECTORS.assetList)?.textContent.includes(TEXTS.noAssets) === true;
  const found = await waitFor(
    () => findAsset(name) ?? (isEmpty() ? "none" : undefined),
    TIMEOUT_MS,
    signal,
  );
  return found === "none" ? undefined : found;
};

/**
 * Returns which picture it added. A click on the picture that Flow already previews, such as the
 * first one of a search, adds it and closes the list. Any other click only previews it.
 */
const addAsset = async (asset: HTMLElement, signal: AbortSignal): Promise<string | undefined> => {
  const id = imageId(asset.querySelector("img"));
  await pause(signal);
  asset.closest("button")?.click();
  // Before the check, so that the checked preview is the one that gets added.
  await pause(signal);
  const isDone = (): boolean => !isOpen() || isPreviewed(asset);
  if (!(await isTrueSoon(isDone, TIMEOUT_MS, signal))) {
    return undefined;
  }
  if (!isOpen()) {
    return id;
  }
  const add = findOne(SELECTORS.addToPrompt);
  add?.click();
  const isAdded = add !== null && (await isTrueSoon(() => !isOpen(), TIMEOUT_MS, signal));
  return isAdded ? id : undefined;
};

/**
 * Adds a picture that the project already has to the prompt, and returns which one. Undefined when
 * it has none, or when Flow's list did not work as expected, and then it is uploaded as before.
 */
export const addFromProject = async (
  name: string,
  signal: AbortSignal,
): Promise<string | undefined> => {
  if (!(await setOpen(true, signal))) {
    return undefined;
  }
  const asset = await search(name, signal);
  const added = asset && (await addAsset(asset, signal));
  await setOpen(false, signal);
  return added;
};
