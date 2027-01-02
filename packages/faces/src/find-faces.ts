import { runFfmpeg } from "@packages/render/ffmpeg";
import { HEIGHT, WIDTH } from "@packages/render/format";
import type { DetectFaces, FaceFrame, FindFaces } from "./face";

const SHEET_SIDE = 1536;

const FRAMES: Record<FaceFrame, { filter: string; height: number; width: number }> = {
  screen: {
    filter: `scale=${String(WIDTH)}:${String(HEIGHT)}:force_original_aspect_ratio=increase,crop=${String(WIDTH)}:${String(HEIGHT)}`,
    height: HEIGHT,
    width: WIDTH,
  },
  whole: {
    filter: `scale=${String(SHEET_SIDE)}:${String(SHEET_SIDE)}:force_original_aspect_ratio=decrease,pad=${String(SHEET_SIDE)}:${String(SHEET_SIDE)}`,
    height: SHEET_SIDE,
    width: SHEET_SIDE,
  },
};

/** Reads a picture file and looks for faces in it. */
export const createFaceFinder =
  (detect: DetectFaces): FindFaces =>
  async (file, frame, signal) => {
    const { filter, height, width } = FRAMES[frame];
    const data = await runFfmpeg(
      ["-i", file, "-vf", filter, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
      { signal },
    );
    const found = await detect({ data, height, width });
    signal?.throwIfAborted();
    return found;
  };
