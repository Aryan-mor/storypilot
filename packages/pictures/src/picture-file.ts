import type { PictureMediaType } from "./picture-options";

export interface PictureFile {
  bytes: Uint8Array<ArrayBuffer>;
  mediaType: PictureMediaType;
}
