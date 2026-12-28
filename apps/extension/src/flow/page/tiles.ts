import { findAll } from "../../page/dom";
import { pictureId } from "./picture-url";
import { SELECTORS, TEXTS } from "./selectors";

const picturesIn = (root: ParentNode): HTMLImageElement[] =>
  findAll(SELECTORS.tilePicture, root).filter((image) => image instanceof HTMLImageElement);

const idsOf = (images: readonly HTMLImageElement[]): Set<string> =>
  new Set(images.map(({ src }) => pictureId(src)));

/** Every picture on the page, also the references in the prompt box. */
export const visiblePictureIds = (): Set<string> => idsOf(picturesIn(document));

export const tilePictureIds = (): Set<string> => idsOf(findAll(SELECTORS.tile).flatMap(picturesIn));

const ancestorsOf = (element: Element): Element[] => {
  const ancestors: Element[] = [];
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    ancestors.push(parent);
  }
  return ancestors;
};

const isScrolledDown = (element: Element): boolean =>
  ancestorsOf(element).some(({ scrollTop }) => scrollTop > 0);

export const scrollToNewest = (): void => {
  for (const ancestor of findAll(SELECTORS.tile).flatMap(ancestorsOf)) {
    ancestor.scrollTop = 0;
  }
};

/** The pictures that are in the prompt box as references. */
export const referencePictureIds = (): Set<string> =>
  idsOf(findAll(SELECTORS.reference).filter((image) => image instanceof HTMLImageElement));

/** An uploaded reference gets its own tile, which can come after the tile of the new picture. */
const isReferenceTile = (tile: HTMLElement, references: ReadonlySet<string>): boolean => {
  const pictures = picturesIn(tile);
  return pictures.length > 0 && pictures.every(({ src }) => references.has(pictureId(src)));
};

/**
 * The tile in the first place of the grid, where Flow puts new ones. Flow removes tiles that are
 * scrolled out of view, so after scrolling an old tile could look like the newest one.
 */
const newestTile = (references: ReadonlySet<string>): HTMLElement | undefined => {
  const [first] = findAll(SELECTORS.tile)
    .filter((tile) => !isReferenceTile(tile, references))
    .map((tile) => ({ box: tile.getBoundingClientRect(), tile }))
    .toSorted((one, other) => one.box.top - other.box.top || one.box.left - other.box.left);
  return first && !isScrolledDown(first.tile) ? first.tile : undefined;
};

/** The newest picture, once it loaded. */
export const findNewPicture = (
  known: ReadonlySet<string>,
  references: ReadonlySet<string>,
): HTMLImageElement | undefined => {
  const tile = newestTile(references);
  return (
    tile &&
    picturesIn(tile).find(
      (image) => image.complete && image.naturalWidth > 0 && !known.has(pictureId(image.src)),
    )
  );
};

/** The newest tile, when Flow could not make its picture. */
export const findFailedTile = (references: ReadonlySet<string>): HTMLElement | undefined => {
  const tile = newestTile(references);
  return tile && TEXTS.failed.test(tile.textContent) ? tile : undefined;
};
