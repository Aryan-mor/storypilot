import {
  PICTURE_SHAPES,
  type PictureShape,
  type PictureSize,
} from "@packages/protocol/picture-options";
import { ApiError } from "../api-error";

const LARGE_SIDE = 2048;
const LARGE_QUALITIES = new Set(["hd", "high", "max", "xhigh"]);
const SIZE_PATTERN = /^(\d{2,5})x(\d{2,5})$/;

const ratioOf = (shape: PictureShape): number => {
  const [width = 1, height = 1] = shape.split(":").map(Number);
  return width / height;
};

/** On a log scale, so that twice as wide is as far off as twice as tall. */
const nearestShape = (ratio: number): PictureShape => {
  const distance = (shape: PictureShape): number => Math.abs(Math.log(ratio / ratioOf(shape)));
  return PICTURE_SHAPES.reduce((best, shape) => (distance(shape) < distance(best) ? shape : best));
};

const readSize = (size: string): [number, number] => {
  if (size === "auto") {
    return [1, 1];
  }
  const match = SIZE_PATTERN.exec(size);
  if (!match) {
    throw new ApiError("invalid_request", 'Give the size as "1024x1536", or leave it out.');
  }
  return [Number(match[1]), Number(match[2])];
};

/** Flow knows three shapes and two sizes, so the nearest ones are taken. */
export const pictureSettings = (
  size: string | null | undefined,
  quality: string | null | undefined,
): { shape: PictureShape; size: PictureSize } => {
  const [width, height] = readSize(size ?? "auto");
  const isLarge = Math.max(width, height) >= LARGE_SIDE || LARGE_QUALITIES.has(quality ?? "");
  return { shape: nearestShape(width / height), size: isLarge ? "2k" : "1k" };
};
