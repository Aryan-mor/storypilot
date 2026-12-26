import { runFfmpeg } from "./ffmpeg";
import { SAMPLE_RATE } from "./format";
import { matchSpeech } from "./match-speech";
import { findSpeech, type Span } from "./speech";

/** One spoken line, without silence around it and with its long pauses shortened. */
export interface Clip {
  samples: Int16Array;
  spans: readonly Span[];
  text: string;
}

const EDGE = 0.04 * SAMPLE_RATE;
const MAX_PAUSE = 0.35 * SAMPLE_RATE;

const decodeAudio = async (audio: Uint8Array, signal?: AbortSignal): Promise<Int16Array> => {
  const format = ["-f", "s16le", "-ac", "1", "-ar", String(SAMPLE_RATE)];
  const bytes = await runFfmpeg(["-i", "pipe:0", ...format, "pipe:1"], { input: audio, signal });
  return new Int16Array(new Uint8Array(bytes).buffer);
};

const joinSamples = (parts: readonly Int16Array[]): Int16Array => {
  const joined = new Int16Array(parts.reduce((length, part) => length + part.length, 0));
  let at = 0;
  for (const part of parts) {
    joined.set(part, at);
    at += part.length;
  }
  return joined;
};

/** Keeps both ends of a pause, where words fade out and breaths begin. */
const shortenPause = (pause: Int16Array): Int16Array =>
  pause.length <= MAX_PAUSE
    ? pause
    : joinSamples([pause.subarray(0, MAX_PAUSE / 2), pause.subarray(-MAX_PAUSE / 2)]);

export const cutClip = (samples: Int16Array, spans: readonly Span[], text: string): Clip => {
  const parts: Int16Array[] = [];
  const kept: Span[] = [];
  let length = 0;
  const keep = (part: Int16Array): void => {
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
  return { samples: joinSamples(parts), spans: kept, text };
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
