import type { Face, StoryPace } from "./reel";

/** What the camera sees: a square part of the picture, as fractions of it. */
export interface Frame {
  left: number;
  size: number;
  top: number;
}

/** Where the camera is at a frame of the shot, and how it got there from the stop before. */
export interface Stop {
  ease: boolean;
  frame: number;
  view: Frame;
}

interface CameraPathOptions {
  /** The face of whoever says each line. Null where none is to be seen. */
  faces: readonly (Face | null)[];
  fps: number;
  /** How long the shot is. */
  frames: number;
  /** The frame of the shot at which each line starts. */
  lineStarts: readonly number[];
  pace: StoryPace;
}

/** How high a face is on screen when the camera has arrived, as a part of the screen. */
const FACE_HEIGHT = 0.2;
/** Where the middle of the face is on screen, above the subtitles. */
const FACE_Y = 0.36;
const MIN_ZOOM = 1.12;
/** A picture is not much larger than the video, so more zoom than this looks soft. */
const MAX_ZOOM = 1.8;
/** The camera never stands still: it comes this much closer while it stays. */
const DRIFT = 1.05;
const MOVE_SECONDS: Record<StoryPace, number> = { fast: 0.45, standard: 0.7 };
/** The camera sets off this long before the line, so that it is on its way when the voice starts. */
const LEAD_SECONDS = 0.15;

const WIDE: Frame = { left: 0, size: 1, top: 0 };

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** A view that shows the point (x, y) of the picture at (0.5, atY) of the screen, if it can. */
const viewOf = (x: number, y: number, zoom: number, atY: number): Frame => {
  const size = 1 / zoom;
  return {
    left: clamp(x - size / 2, 0, 1 - size),
    size,
    top: clamp(y - size * atY, 0, 1 - size),
  };
};

interface Target {
  arrival: Frame;
  /** The view that the camera drifts to while it stays. */
  rest: Frame;
}

const targetOf = (face: Face | null): Target => {
  if (!face) {
    return { arrival: WIDE, rest: viewOf(0.5, 0.5, DRIFT, 0.5) };
  }
  const x = face.x + face.width / 2;
  const y = face.y + face.height / 2;
  const zoom = clamp(FACE_HEIGHT / face.height, MIN_ZOOM, MAX_ZOOM);
  return { arrival: viewOf(x, y, zoom, FACE_Y), rest: viewOf(x, y, zoom * DRIFT, FACE_Y) };
};

interface Turn {
  face: Face | null;
  from: number;
}

const isSameFace = (a: Face | null | undefined, b: Face | null): boolean =>
  a === b || (!!a && !!b && a.x === b.x && a.y === b.y);

/** The frames at which the camera has somewhere else to go. */
const turnsOf = ({ faces, fps, lineStarts }: CameraPathOptions): Turn[] => {
  const lead = Math.round(LEAD_SECONDS * fps);
  const turns: Turn[] = [];
  for (const [index, start] of lineStarts.entries()) {
    const face = faces[index] ?? null;
    if (turns.length === 0 || !isSameFace(turns.at(-1)?.face, face)) {
      turns.push({ face, from: Math.max(0, start - lead) });
    }
  }
  return turns;
};

/**
 * The way of the camera through a shot: from the whole picture to the face of whoever speaks, and
 * on to the next one. Null when no face of a speaker is to be seen, so the shot moves as it would.
 */
export const cameraPath = (options: CameraPathOptions): null | Stop[] => {
  const { faces, fps, frames, pace } = options;
  if (faces.every((face) => face === null)) {
    return null;
  }
  const move = Math.round(MOVE_SECONDS[pace] * fps);
  const last = Math.max(frames - 1, 1);
  const turns = turnsOf(options);
  const stops: Stop[] = [{ ease: false, frame: 0, view: WIDE }];
  const add = (frame: number, view: Frame, ease: boolean): void => {
    const after = (stops.at(-1)?.frame ?? 0) + 1;
    stops.push({ ease, frame: Math.max(frame, after), view });
  };
  for (const [index, { face, from }] of turns.entries()) {
    const until = Math.min(turns[index + 1]?.from ?? last, last);
    const { arrival, rest } = targetOf(face);
    const leaves = stops.at(-1);
    if (leaves && from > leaves.frame) {
      add(from, leaves.view, false);
    }
    const now = stops.at(-1)?.frame ?? 0;
    // The first line of a shot can be about the whole picture, which the camera shows already.
    const arrives = arrival === stops.at(-1)?.view ? now : Math.min(now + move, until);
    if (arrives > now) {
      add(arrives, arrival, true);
    }
    add(until, rest, false);
  }
  return stops;
};

const PARTS = ["left", "size", "top"] as const;

/** An ffmpeg expression for one number of the view at the frame that `frame` says. */
const along = (stops: readonly Stop[], part: (typeof PARTS)[number], frame: string): string => {
  const terms = stops.slice(1).flatMap((stop, index) => {
    const before = stops[index];
    const change = before ? stop.view[part] - before.view[part] : 0;
    if (!before || Math.abs(change) < 0.00001) {
      return [];
    }
    const span = String(stop.frame - before.frame);
    const done = `clip((${frame}-${String(before.frame)})/${span},0,1)`;
    const eased = stop.ease ? `(1-cos(PI*${done}))/2` : done;
    return [`+(${change.toFixed(5)})*${eased}`];
  });
  return `(${(stops[0]?.view[part] ?? 0).toFixed(5)}${terms.join("")})`;
};

/** The view along the path, as ffmpeg expressions for the `perspective` filter. */
export const pathView = (
  stops: readonly Stop[],
  frame: string,
): { x: string; y: string; zoom: string } => {
  const [left, size, top] = PARTS.map((part) => along(stops, part, frame));
  return { x: `W*${left ?? "0"}`, y: `H*${top ?? "0"}`, zoom: `(1/${size ?? "1"})` };
};
