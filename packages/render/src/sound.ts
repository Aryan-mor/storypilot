import type { Clip } from "./clip";
import { SAMPLE_RATE } from "./format";
import { toInt16 } from "./loudness";

const FORMAT = `aformat=sample_rates=${String(SAMPLE_RATE)}:channel_layouts=stereo`;
/** The level Instagram and YouTube play at, so they do not change it again. */
const LOUDNESS = "loudnorm=I=-14:TP=-1:LRA=11";
const MUSIC_DB = -14;
/** Lowers the music while someone speaks and lets it back up in the pauses. */
const DUCK = "sidechaincompress=threshold=0.03:ratio=6:attack=20:release=500";
const FADE_IN = 0.3;
const FADE_OUT = 1.5;

export interface PlacedClip {
  clip: Clip;
  /** In seconds from the start of the video. */
  start: number;
}

/** One track as long as the video, with silence between the clips. */
export const voiceTrack = (placed: readonly PlacedClip[], seconds: number): Int16Array => {
  const track = new Int16Array(Math.round(seconds * SAMPLE_RATE));
  for (const { clip, start } of placed) {
    track.set(toInt16(clip.samples), Math.round(start * SAMPLE_RATE));
  }
  return track;
};

/** Makes `[sound]` from the voice in input 1 and, when there is music, input 2. */
export const soundFilter = (seconds: number, hasMusic: boolean): string => {
  const length = `atrim=0:${String(seconds)}`;
  if (!hasMusic) {
    return `[1:a]${FORMAT},${length},${LOUDNESS}[sound]`;
  }
  const fadeOut = `afade=t=out:st=${String(Math.max(0, seconds - FADE_OUT))}:d=${String(FADE_OUT)}`;
  return [
    `[1:a]${FORMAT},${length},asplit=2[voice][key]`,
    `[2:a]${FORMAT},${length},volume=${String(MUSIC_DB)}dB,afade=t=in:d=${String(FADE_IN)},${fadeOut}[music]`,
    `[music][key]${DUCK}[bed]`,
    `[voice][bed]amix=inputs=2:normalize=0:duration=first,${LOUDNESS}[sound]`,
  ].join(";");
};
