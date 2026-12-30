/** The size that the model was tested with. It fits a graphics card with 8 GB. */
export const TAKE_WIDTH = 704;
export const TAKE_HEIGHT = 1280;
export const TAKE_FPS = 24;

/** The model makes this many frames at a time, after the first one. */
const FRAME_GROUP = 8;
const MIN_FRAMES = 49;
const MAX_FRAMES = 241;
const ROUNDING = 1e-6;

/** The longest video that the model makes in one piece. */
export const MAX_TAKE_SECONDS = MAX_FRAMES / TAKE_FPS;

export const takeSeconds = (frames: number): number => frames / TAKE_FPS;

/** The shortest length that the model can make and that covers this time. */
export const framesFor = (seconds: number): number => {
  const groups = Math.ceil((seconds * TAKE_FPS - 1) / FRAME_GROUP - ROUNDING);
  return Math.max(MIN_FRAMES, groups * FRAME_GROUP + 1);
};
