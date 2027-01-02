import { pathView, type Stop } from "./follow-camera";
import { HEIGHT, WIDTH } from "./format";
import type { Crop, Framing, Motion, StoryPace } from "./reel";

/**
 * ffmpeg's `zoompan` moves in whole pixels, so a slow camera stutters. `perspective` moves in parts
 * of a pixel, and on a picture larger than the screen it stays sharp.
 */
const SUPERSAMPLE = 1.5;
const PUSH_IN_STANDARD = 0.12;
const PUSH_IN_FAST = 0.18;
const PUNCH_IN_ZOOM = 0.22;
const PUNCH_IN_FRACTION = 0.22;
const PAN_ZOOM_STANDARD = 1.15;
const PAN_ZOOM_FAST = 1.22;
const CARD_LOOK = "gblur=sigma=24,eq=brightness=-0.22:saturation=0.8";
const FLASHBACK_LOOK =
  "eq=saturation=0.45:contrast=1.06:brightness=0.02,colorbalance=rs=0.08:gs=0.03:bs=-0.09:rm=0.06:gm=0.02:bm=-0.07,vignette=PI/4";
const CROP_UNSHARP = "unsharp=3:3:0.5:3:3:0.0";

const FRAMING_PRESET: Record<Framing, { x: number; y: number; zoom: number }> = {
  closeup: { x: 0.5, y: 0.28, zoom: 1.65 },
  insert: { x: 0.5, y: 0.6, zoom: 2 },
  medium: { x: 0.5, y: 0.35, zoom: 1.25 },
  wide: { x: 0.5, y: 0.5, zoom: 1 },
};

export interface ShotFilterOptions {
  crop?: Crop | undefined;
  flashback?: boolean | undefined;
  framing?: Framing | undefined;
  pace?: StoryPace | undefined;
  /** The way of a camera that follows the speaker. It takes the place of the motion and the framing. */
  path?: null | readonly Stop[] | undefined;
}

interface View {
  x: string;
  y: string;
  zoom: string;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const resolveCrop = (
  framing: Framing = "wide",
  crop?: Crop,
): { x: number; y: number; zoom: number } => {
  const preset = FRAMING_PRESET[framing];
  return {
    x: clamp(crop?.x ?? preset.x, 0, 1),
    y: clamp(crop?.y ?? preset.y, 0, 1),
    zoom: clamp(crop?.zoom ?? preset.zoom, 1, 3),
  };
};

/** Cuts a picture to what the framing shows of it. None for the whole picture. */
export const cropFilters = (framing?: Framing, crop?: Crop): string[] => {
  const { x, y, zoom } = resolveCrop(framing, crop);
  const by = zoom.toFixed(4);
  return zoom > 1.001
    ? [
        `crop=w=iw/${by}:h=ih/${by}:x='(iw-iw/${by})*${x.toFixed(4)}':y='(ih-ih/${by})*${y.toFixed(4)}'`,
      ]
    : [];
};

/** The part of the picture seen at `progress`, an ffmpeg expression that goes from 0 to 1. */
const viewAt = (
  motion: Exclude<Motion, "static">,
  progress: string,
  pace: StoryPace,
  framing: Framing,
): View => {
  const push = pace === "fast" ? PUSH_IN_FAST : PUSH_IN_STANDARD;
  const pan = pace === "fast" ? PAN_ZOOM_FAST : PAN_ZOOM_STANDARD;
  let zoom: string;
  switch (motion) {
    case "push_in":
      zoom = `(1+${String(push)}*${progress})`;
      break;
    case "punch_in":
      zoom = `(1+${String(PUNCH_IN_ZOOM)}*min(1,(${progress})/${String(PUNCH_IN_FRACTION)}))`;
      break;
    case "pan_left":
    case "pan_right":
      zoom = String(pan);
      break;
  }
  const spareX = `(W-W/${zoom})`;
  // In fast episodes the moving camera takes the lower part of the picture, so faces rise above
  // the subtitles. An insert stays on the object in its middle.
  const y = pace === "fast" && framing !== "insert" ? `(H-H/${zoom})` : `(H-H/${zoom})/2`;
  switch (motion) {
    case "pan_left":
      return { x: `${spareX}*(1-${progress})`, y, zoom };
    case "pan_right":
      return { x: `${spareX}*${progress}`, y, zoom };
    case "punch_in":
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

/** Where the camera is at each frame. Null when it stands still. */
const movingView = (
  motion: Motion,
  progress: string,
  frame: string,
  { framing = "wide", pace = "standard", path }: ShotFilterOptions,
): null | View => {
  if (path) {
    return pathView(path, frame);
  }
  return motion === "static" ? null : viewAt(motion, progress, pace, framing);
};

const cameraFilter = (
  motion: Motion,
  progress: string,
  frame: string,
  options: ShotFilterOptions = {},
  extraLook?: string,
): string => {
  const { path } = options;
  // The path is over the whole picture, so that a face is where it was found.
  const preCrop = path ? [] : cropFilters(options.framing, options.crop);
  const view = movingView(motion, progress, frame, options);
  const scale = view ? SUPERSAMPLE : 1;
  const size = `${String(WIDTH * scale)}:${String(HEIGHT * scale)}`;
  const sharpen = path || preCrop.length > 0 ? [CROP_UNSHARP] : [];
  const move = view
    ? [moveFilter(view), `scale=${String(WIDTH)}:${String(HEIGHT)}:flags=bicubic`]
    : [];
  const looks = [...(options.flashback ? [FLASHBACK_LOOK] : []), ...(extraLook ? [extraLook] : [])];
  return [
    ...preCrop,
    `scale=${size}:force_original_aspect_ratio=increase:flags=lanczos:out_range=tv`,
    `crop=${size}`,
    ...sharpen,
    "format=yuv444p",
    "loop=loop=-1:size=1",
    ...move,
    ...looks,
    "format=yuv420p",
    "setsar=1",
  ].join(",");
};

/**
 * Turns one picture, read at the video's frame rate, into smooth movement that fills the
 * screen. The movement ends after `frames` frames.
 */
export const shotFilter = (
  motion: Motion,
  frames: number,
  options: ShotFilterOptions = {},
): string =>
  // `perspective` counts its frames from 1.
  cameraFilter(motion, `((on-1)/${String(Math.max(frames - 1, 1))})`, "(on-1)", options);

/** Holds the end of the last shot, blurred and darker, behind the vote card. */
export const cardFilter = (motion: Motion, options: ShotFilterOptions = {}): string =>
  cameraFilter(motion, "1", String(options.path?.at(-1)?.frame ?? 0), options, CARD_LOOK);

/** Scales a pre-cropped video shot to fill 1080x1920. Only `punch_in` moves on top of the model. */
export const videoShotFilter = (
  motion: Motion,
  frames: number,
  options: Pick<ShotFilterOptions, "flashback" | "pace"> = {},
): string => {
  const pace = options.pace ?? "fast";
  const scale = motion === "punch_in" ? SUPERSAMPLE : 1;
  const size = `${String(WIDTH * scale)}:${String(HEIGHT * scale)}`;
  const move =
    motion === "punch_in"
      ? [
          moveFilter(
            viewAt("punch_in", `((on-1)/${String(Math.max(frames - 1, 1))})`, pace, "wide"),
          ),
          `scale=${String(WIDTH)}:${String(HEIGHT)}:flags=bicubic`,
        ]
      : [];
  const looks = options.flashback ? [FLASHBACK_LOOK] : [];
  return [
    "setpts=PTS-STARTPTS",
    `scale=${size}:force_original_aspect_ratio=increase:flags=lanczos:out_range=tv`,
    `crop=${size}`,
    "format=yuv444p",
    ...move,
    ...looks,
    "format=yuv420p",
    "setsar=1",
  ].join(",");
};

/** Holds the last frame of a video shot, blurred and darker, behind the end card. */
export const videoCardFilter = (options: Pick<ShotFilterOptions, "flashback"> = {}): string => {
  const size = `${String(WIDTH)}:${String(HEIGHT)}`;
  const looks = [...(options.flashback ? [FLASHBACK_LOOK] : []), CARD_LOOK];
  return [
    `scale=${size}:force_original_aspect_ratio=increase:flags=lanczos:out_range=tv`,
    `crop=${size}`,
    "format=yuv444p",
    "loop=loop=-1:size=1",
    ...looks,
    "format=yuv420p",
    "setsar=1",
  ].join(",");
};
