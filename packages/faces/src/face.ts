/** Where a face is. Each number is 0 to 1 of the picture that was looked at. */
export interface FaceBox {
  height: number;
  width: number;
  x: number;
  y: number;
}

export interface FoundFace {
  box: FaceBox;
  /** What the face looks like. Faces of one person are close to each other. */
  descriptor: Float32Array;
}

/** A picture as three bytes for each pixel: red, green and blue. */
export interface Pixels {
  data: Uint8Array;
  height: number;
  width: number;
}

export type DetectFaces = (pixels: Pixels) => Promise<readonly FoundFace[]>;

/**
 * `screen` looks at the picture as it fills a 9:16 video, so that a box fits the video. `whole`
 * looks at all of it, for a character sheet.
 */
export type FaceFrame = "screen" | "whole";

export type FindFaces = (
  file: string,
  frame: FaceFrame,
  signal?: AbortSignal,
) => Promise<readonly FoundFace[]>;
