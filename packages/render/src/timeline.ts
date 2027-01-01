import type { Clip } from "./clip";
import { FPS, SAMPLE_RATE } from "./format";
import type { Reel, StoryPace } from "./reel";

/** A stretch of the video, in whole frames so that the voice never drifts from the picture. */
export interface Window {
  frames: number;
  start: number;
}

export interface ShotWindow extends Window {
  /** When each line starts, in seconds from the start of the video. */
  lineStarts: readonly number[];
}

export interface Timeline {
  card: ShotWindow;
  shots: readonly ShotWindow[];
  totalFrames: number;
}

export interface TimelineOptions {
  /** For each shot that is a clip of a fixed length, its frames. */
  clipFrames?: readonly (number | undefined)[] | undefined;
  /** Frame rate of the finished video. Defaults to 30. */
  fps?: number | undefined;
  /** Pause between spoken lines of a shot, in milliseconds. */
  lineGapMs?: number | undefined;
  /** Editing pace of the story. */
  pace?: StoryPace | undefined;
}

interface Pace {
  /** Seconds before the first line. */
  lead: number;
  minimum: number;
  /** Seconds after the last line. */
  tail: number;
}

const SHOT_PACE: Pace = { lead: 0.15, minimum: 2.5, tail: 0.35 };
const FAST_SHOT_PACE: Pace = { lead: 0.08, minimum: 1.5, tail: 0.15 };
export const CARD_PACE: Pace = { lead: 0.3, minimum: 5, tail: 0.5 };
/** Pause after the last shot before a to-be-continued closing line. */
export const FOLLOW_CARD_LEAD = 1;
const LINE_GAP = 0.3;
const FRAME_EPSILON = 1e-6;

export const toSeconds = (frames: number, fps = FPS): number => frames / fps;

export const windowEnd = ({ frames, start }: Window, fps = FPS): number =>
  toSeconds(start + frames, fps);

const placeLines = (
  start: number,
  lineSeconds: readonly number[],
  pace: Pace,
  lineGap: number,
  fps: number,
): ShotWindow => {
  const lineStarts: number[] = [];
  let at = pace.lead;
  for (const seconds of lineSeconds) {
    lineStarts.push(toSeconds(start, fps) + at);
    at += seconds + lineGap;
  }
  const spoken = lineSeconds.length > 0 ? at - lineGap + pace.tail : 0;
  const frames = Math.ceil(Math.max(pace.minimum, spoken) * fps - FRAME_EPSILON);
  return { frames, lineStarts, start };
};

/** Each shot lasts as long as its lines need, then comes the card with its narration. */
export const buildTimeline = (
  shots: readonly (readonly number[])[],
  cardSeconds: number,
  cardLead = CARD_PACE.lead,
  options: TimelineOptions = {},
): Timeline => {
  const fps = options.fps ?? FPS;
  const shotPace = options.pace === "fast" ? FAST_SHOT_PACE : SHOT_PACE;
  const lineGap =
    options.lineGapMs !== undefined ? Math.max(0, options.lineGapMs / 1000) : LINE_GAP;
  const windows: ShotWindow[] = [];
  let start = 0;
  for (const [index, lineSeconds] of shots.entries()) {
    const fixed = options.clipFrames?.[index];
    const window =
      fixed === undefined
        ? placeLines(start, lineSeconds, shotPace, lineGap, fps)
        : { frames: fixed, lineStarts: [toSeconds(start, fps)], start };
    windows.push(window);
    start += window.frames;
  }
  const card = placeLines(start, [cardSeconds], { ...CARD_PACE, lead: cardLead }, LINE_GAP, fps);
  return { card, shots: windows, totalFrames: start + card.frames };
};

const clipSeconds = ({ samples }: Clip): number => samples.length / SAMPLE_RATE;

/** The timeline of a reel with the sound of each of its shots and of its card. */
export const reelTimeline = (
  { cardLead, fps, lineGapMs, pace, shots }: Reel,
  voice: { card: Clip; shots: readonly (readonly Clip[])[] },
): Timeline =>
  buildTimeline(
    voice.shots.map((clips) => clips.map(clipSeconds)),
    clipSeconds(voice.card),
    cardLead,
    { clipFrames: shots.map(({ clipFrames }) => clipFrames), fps, lineGapMs, pace },
  );
