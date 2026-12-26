import { HEIGHT, WIDTH } from "./format";
import type { Motion } from "./reel";

/**
 * ffmpeg's `zoompan` moves in whole pixels, so a slow camera stutters. `perspective` moves in parts
 * of a pixel, and on a picture larger than the screen it stays sharp.
 */
const SUPERSAMPLE = 1.5;
const PUSH_IN = 0.12;
const PAN_ZOOM = 1.15;
const CARD_LOOK = "gblur=sigma=24,eq=brightness=-0.22:saturation=0.8";

interface View {
  x: string;
  y: string;
  zoom: string;
}

/** The part of the picture seen at `progress`, an ffmpeg expression that goes from 0 to 1. */
const viewAt = (motion: Exclude<Motion, "static">, progress: string): View => {
  const zoom = motion === "push_in" ? `(1+${String(PUSH_IN)}*${progress})` : String(PAN_ZOOM);
  const spareX = `(W-W/${zoom})`;
  const y = `(H-H/${zoom})/2`;
  switch (motion) {
    case "pan_left":
      return { x: `${spareX}*(1-${progress})`, y, zoom };
    case "pan_right":
      return { x: `${spareX}*${progress}`, y, zoom };
    case "push_in":
      return { x: `${spareX}/2`, y, zoom };
  }
};

const moveFilter = ({ x, y, zoom }: View): string => {
  const right = `${x}+W/${zoom}`;
  const bottom = `${y}+H/${zoom}`;
  const top = `x0='${x}':y0='${y}':x1='${right}':y1='${y}'`;
  const low = `x2='${x}':y2='${bottom}':x3='${right}':y3='${bottom}'`;
  return `perspective=${top}:${low}:interpolation=cubic:eval=frame`;
};

const cameraFilter = (motion: Motion, progress: string, look?: string): string => {
  const scale = motion === "static" ? 1 : SUPERSAMPLE;
  const size = `${String(WIDTH * scale)}:${String(HEIGHT * scale)}`;
  const move =
    motion === "static"
      ? []
      : [
          moveFilter(viewAt(motion, progress)),
          `scale=${String(WIDTH)}:${String(HEIGHT)}:flags=bicubic`,
        ];
  return [
    `scale=${size}:force_original_aspect_ratio=increase:flags=lanczos:out_range=tv`,
    `crop=${size}`,
    "format=yuv444p",
    "loop=loop=-1:size=1",
    ...move,
    ...(look ? [look] : []),
    "format=yuv420p",
    "setsar=1",
  ].join(",");
};

/**
 * Turns one picture, read at the video's frame rate, into endless slow movement that fills the
 * screen. The movement ends after `frames` frames.
 */
export const shotFilter = (motion: Motion, frames: number): string =>
  // `perspective` counts its frames from 1.
  cameraFilter(motion, `((on-1)/${String(Math.max(frames - 1, 1))})`);

/** Holds the end of the last shot, blurred and darker, behind the vote card. */
export const cardFilter = (motion: Motion): string => cameraFilter(motion, "1", CARD_LOOK);
