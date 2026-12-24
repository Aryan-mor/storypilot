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

const isScrolledDown = (element: Element): boolean => {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (parent.scrollTop > 0) {
      return true;
    }
  }
  return false;
};

/**
 * The tile in the first place of the grid, where Flow puts new ones. Flow removes tiles that are
 * scrolled out of view, so after scrolling an old tile could look like the newest one.
 */
const newestTile = (): HTMLElement | undefined => {
  const [first] = findAll(SELECTORS.tile)
    .map((tile) => ({ box: tile.getBoundingClientRect(), tile }))
    .toSorted((one, other) => one.box.top - other.box.top || one.box.left - other.box.left);
  return first && !isScrolledDown(first.tile) ? first.tile : undefined;
};

/** The newest picture, once it loaded. */
export const findNewPicture = (known: ReadonlySet<string>): HTMLImageElement | undefined => {
  const tile = newestTile();
  return (
    tile &&
    picturesIn(tile).find(
      (image) => image.complete && image.naturalWidth > 0 && !known.has(pictureId(image.src)),
    )
  );
};

/** The newest tile, when Flow could not make its picture. */
export const findFailedTile = (): HTMLElement | undefined => {
  const tile = newestTile();
  return tile && TEXTS.failed.test(tile.textContent) ? tile : undefined;
};
