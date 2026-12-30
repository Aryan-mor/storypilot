import { runFfmpeg } from "./ffmpeg";
import { SAMPLE_RATE } from "./format";
import { matchSpeech } from "./match-speech";
import { findSpeech, type Span } from "./speech";

/** One spoken line, without silence around it and with its long pauses shortened. */
export interface Clip {
  samples: Float32Array;
  spans: readonly Span[];
  /** How the line is spoken, such as "calm" or "whispering". */
  style: string;
  text: string;
}

const EDGE = 0.04 * SAMPLE_RATE;
const MAX_PAUSE = 0.35 * SAMPLE_RATE;

export const floatsFromBytes = (bytes: Uint8Array): Float32Array => {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Float32Array(copy.buffer);
};

export const bytesOfFloats = (samples: Float32Array): Uint8Array =>
  new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);

const decodeAudio = async (audio: Uint8Array, signal?: AbortSignal): Promise<Float32Array> => {
  const format = ["-f", "f32le", "-ac", "1", "-ar", String(SAMPLE_RATE)];
  const bytes = await runFfmpeg(["-i", "pipe:0", ...format, "pipe:1"], { input: audio, signal });
  return floatsFromBytes(bytes);
};

const joinSamples = (parts: readonly Float32Array[]): Float32Array => {
  const joined = new Float32Array(parts.reduce((length, part) => length + part.length, 0));
  let at = 0;
  for (const part of parts) {
    joined.set(part, at);
    at += part.length;
  }
  return joined;
};

/** Keeps both ends of a pause, where words fade out and breaths begin. */
const shortenPause = (pause: Float32Array): Float32Array =>
  pause.length <= MAX_PAUSE
    ? pause
    : joinSamples([pause.subarray(0, MAX_PAUSE / 2), pause.subarray(-MAX_PAUSE / 2)]);

export const cutClip = (
  samples: Float32Array,
  spans: readonly Span[],
  text: string,
  style = "",
): Clip => {
  const parts: Float32Array[] = [];
  const kept: Span[] = [];
  let length = 0;
  const keep = (part: Float32Array): void => {
    parts.push(part);
    length += part.length;
  };

  let previousEnd: number | undefined;
  for (const { end, start } of spans) {
    keep(
      previousEnd === undefined
        ? samples.subarray(Math.max(0, start - EDGE), start)
        : shortenPause(samples.subarray(previousEnd, start)),
    );
    kept.push({ end: length + end - start, start: length });
    keep(samples.subarray(start, end));
    previousEnd = end;
  }
  if (previousEnd !== undefined) {
    keep(samples.subarray(previousEnd, previousEnd + EDGE));
  }
  return { samples: joinSamples(parts), spans: kept, style, text };
};

/**
 * Cuts one recording into a clip for each of its lines. Undefined when the lines cannot be told
 * apart; then record them one by one.
 */
export const cutRecording = async (
  audio: Uint8Array,
  lines: readonly string[],
  signal?: AbortSignal,
): Promise<Clip[] | undefined> => {
  const samples = await decodeAudio(audio, signal);
  const groups = matchSpeech(findSpeech(samples), lines);
  return groups?.map((spans, index) => cutClip(samples, spans, lines[index] ?? ""));
};
