import { z } from "zod";
import type { PictureFile } from "@packages/protocol/files";
import { MAX_FILE_BYTES } from "@packages/protocol/limits";
import { PICTURE_MEDIA_TYPES, type PictureShape } from "@packages/protocol/picture-options";
import { PageProblem } from "../../page/page-problem";
import { fullSizeUrl } from "./picture-url";

const SHAPE_TOLERANCE = 0.03;
const mediaTypeSchema = z.enum(PICTURE_MEDIA_TYPES);

const checkShape = (image: HTMLImageElement, shape: PictureShape): void => {
  const [width = 1, height = 1] = shape.split(":").map(Number);
  const wanted = width / height;
  if (Math.abs(image.naturalWidth / image.naturalHeight / wanted - 1) > SHAPE_TOLERANCE) {
    throw new PageProblem(
      `Flow made the picture in another shape than ${shape}. It is still in Flow.`,
    );
  }
};

/** Reads the picture in the size it was made, not the small copy that the grid shows. */
export const downloadPicture = async (
  image: HTMLImageElement,
  shape: PictureShape,
  signal: AbortSignal,
): Promise<PictureFile> => {
  checkShape(image, shape);
  const response = await fetch(fullSizeUrl(image.src), { signal });
  const mediaType = mediaTypeSchema.safeParse(response.headers.get("content-type")?.split(";")[0]);
  if (!response.ok || !mediaType.success) {
    throw new PageProblem("The picture is ready in Flow, but StoryPilot could not save it.");
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_FILE_BYTES) {
    throw new PageProblem("The picture is ready in Flow, but its file is too big to save.");
  }
  return { bytes, mediaType: mediaType.data };
};
