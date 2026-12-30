import type { Clip } from "./clip";
import { runFfmpeg } from "./ffmpeg";
import { SAMPLE_RATE } from "./format";
import { toInt16 } from "./loudness";

const FORMAT = `aformat=sample_rates=${String(SAMPLE_RATE)}:channel_layouts=stereo`;
/** The level Instagram and YouTube play at, so they do not change it again. */
const LOUDNESS = "loudnorm=I=-14:TP=-1:LRA=11";
const MUSIC_DB = -14;
const DEFAULT_SFX_DB = -4;
/** Lowers the music while someone speaks and lets it back up in the pauses. */
const DUCK = "sidechaincompress=threshold=0.03:ratio=6:attack=20:release=500";
const FADE_IN = 0.3;
const FADE_OUT = 1.5;

export interface PlacedClip {
  clip: Clip;
  /** In seconds from the start of the video. */
  start: number;
}

export interface PlacedSfx {
  file: string;
  /** In seconds from the start of the video. */
  start: number;
  /** Gain adjustment in dB. */
  volumeDb?: number | undefined;
}

/** One track as long as the video, with silence between the clips. */
export const voiceTrack = (placed: readonly PlacedClip[], seconds: number): Int16Array => {
  const track = new Int16Array(Math.round(seconds * SAMPLE_RATE));
  for (const { clip, start } of placed) {
    track.set(toInt16(clip.samples), Math.round(start * SAMPLE_RATE));
  }
  return track;
};

/** Saves clips as one sound file, in the format that the extension of its name says. */
export const saveVoiceTrack = async (
  placed: readonly PlacedClip[],
  seconds: number,
  file: string,
  signal?: AbortSignal,
): Promise<void> => {
  const track = voiceTrack(placed, seconds);
  const format = ["-f", "s16le", "-ar", String(SAMPLE_RATE), "-ac", "1"];
  await runFfmpeg([...format, "-i", "pipe:0", file], {
    input: new Uint8Array(track.buffer),
    signal,
  });
};

/** Makes `[sound]` from the voice in input 1, optional music in input 2, and optional SFX after. */
export const soundFilter = (
  seconds: number,
  hasMusic: boolean,
  sfx: readonly PlacedSfx[] = [],
): string => {
  const length = `atrim=0:${String(seconds)}`;
  if (!hasMusic && sfx.length === 0) {
    return `[1:a]${FORMAT},${length},${LOUDNESS}[sound]`;
  }
  const parts: string[] = [];
  const mixInputs: string[] = ["[voice]"];

  if (hasMusic) {
    const fadeOut = `afade=t=out:st=${String(Math.max(0, seconds - FADE_OUT))}:d=${String(FADE_OUT)}`;
    parts.push(
      `[1:a]${FORMAT},${length},asplit=2[voice][key]`,
      `[2:a]${FORMAT},${length},volume=${String(MUSIC_DB)}dB,afade=t=in:d=${String(FADE_IN)},${fadeOut}[music]`,
      `[music][key]${DUCK}[bed]`,
    );
    mixInputs.push("[bed]");
  } else {
    parts.push(`[1:a]${FORMAT},${length}[voice]`);
  }

  const firstSfxInput = hasMusic ? 3 : 2;
  for (const [index, item] of sfx.entries()) {
    const inputIndex = firstSfxInput + index;
    const delayMs = Math.max(0, Math.round(item.start * 1000));
    const gain = item.volumeDb ?? DEFAULT_SFX_DB;
    const label = `[sfx${String(index)}]`;
    parts.push(
      `[${String(inputIndex)}:a]${FORMAT},volume=${String(gain)}dB,adelay=${String(delayMs)}|${String(delayMs)},apad=whole_dur=${String(seconds)},${length}${label}`,
    );
    mixInputs.push(label);
  }

  parts.push(
    `${mixInputs.join("")}amix=inputs=${String(mixInputs.length)}:normalize=0:duration=first,${LOUDNESS}[sound]`,
  );
  return parts.join(";");
};
