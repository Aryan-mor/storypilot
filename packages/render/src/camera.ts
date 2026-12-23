import { FPS, HEIGHT, WIDTH } from "./format";
import type { Motion } from "./reel";

/**
 * ffmpeg's `zoompan` moves in whole pixels of its input, which looks shaky. On a picture four times
 * the size, a whole pixel is only a quarter pixel on screen.
 */
const SUPERSAMPLE = 4;
const PUSH_IN = 0.12;
const PAN_ZOOM = 1.15;
const CARD_LOOK = "gblur=sigma=24,eq=brightness=-0.22:saturation=0.8";
const CENTER_X = "(iw-iw/zoom)/2";
const CENTER_Y = "(ih-ih/zoom)/2";

interface View {
  x: string;
  y: string;
  zoom: string;
}

/** Where the camera is at `progress`, an ffmpeg expression that goes from 0 to 1. */
const viewAt = (motion: Motion, progress: string): View => {
  switch (motion) {
    case "pan_left":
      return { x: `(iw-iw/zoom)*(1-${progress})`, y: CENTER_Y, zoom: String(PAN_ZOOM) };
    case "pan_right":
      return { x: `(iw-iw/zoom)*${progress}`, y: CENTER_Y, zoom: String(PAN_ZOOM) };
    case "push_in":
      return { x: CENTER_X, y: CENTER_Y, zoom: `1+${String(PUSH_IN)}*${progress}` };
    case "static":
      return { x: "0", y: "0", zoom: "1" };
  }
};

const cameraFilter = (motion: Motion, progress: string, frames: number, look?: string): string => {
  const scale = motion === "static" ? 1 : SUPERSAMPLE;
  const size = `${String(WIDTH * scale)}:${String(HEIGHT * scale)}`;
  const { x, y, zoom } = viewAt(motion, progress);
  return [
    `scale=${size}:force_original_aspect_ratio=increase:flags=lanczos:out_range=tv`,
    `crop=${size}`,
    "format=yuv444p",
    `zoompan=z='${zoom}':x='${x}':y='${y}':d=${String(frames)}:s=${String(WIDTH)}x${String(HEIGHT)}:fps=${String(FPS)}`,
    ...(look ? [look] : []),
    "format=yuv420p",
    "setsar=1",
  ].join(",");
};

/** Turns one picture into `frames` frames of slow movement that fill the screen. */
export const shotFilter = (motion: Motion, frames: number): string =>
  cameraFilter(motion, `on/${String(Math.max(frames - 1, 1))}`, frames);

/** Holds the end of the last shot, blurred and darker, behind the vote card. */
export const cardFilter = (motion: Motion, frames: number): string =>
  cameraFilter(motion, "1", frames, CARD_LOOK);
