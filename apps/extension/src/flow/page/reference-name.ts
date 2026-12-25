import type { PictureFile } from "@packages/protocol/files";
import { PICTURE_EXTENSIONS } from "@packages/protocol/picture-options";

/** Enough of the hash that two pictures never get the same name. */
const HASH_BYTES = 8;

/**
 * The same picture always gets the same name, so that one which Flow already has is found again.
 * Flow silently ignores a file whose name has no extension.
 */
export const referenceName = async ({ bytes, mediaType }: PictureFile): Promise<string> => {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  const hash = [...digest.subarray(0, HASH_BYTES)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return `storypilot-${hash}.${PICTURE_EXTENSIONS[mediaType]}`;
};
