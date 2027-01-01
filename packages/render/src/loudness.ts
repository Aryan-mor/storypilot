import type { Clip } from "./clip";
import { bytesOfFloats, floatsFromBytes } from "./clip";
import { readFfmpegLog, runFfmpeg } from "./ffmpeg";
import { SAMPLE_RATE } from "./format";

/** Dialogue loudness of each line. Quieter than this makes the final single-pass mix miss -14 LUFS. */
export const LINE_LOUDNESS_LUFS = -16;
/** Whispered, hushed, quiet or soft lines stay this far below the line target. */
export const QUIET_OFFSET_LU = 2;
/** True-peak ceiling of each normalized line. */
export const LINE_TRUE_PEAK_DB = -1;

export interface LineLoudness {
  quietOffsetLu?: number;
  targetLufs?: number;
  truePeakDb?: number;
}

interface LoudnessTools {
  loudness?: LineLoudness;
  signal?: AbortSignal | undefined;
}

/** Each line already starts its own ffmpeg processes. */
const LINES_AT_ONCE = 3;
/** Short lines are repeated for the meter; ebur128 is less accurate under this length. */
const MEASURE_SECONDS = 3;
/** Lets the last gating block finish without changing the line that is kept. */
const MEASURE_PAD_SECONDS = 0.4;
const SILENCE_LUFS = -70;
const SILENCE_PEAK = 412 / 32_768;
const OVERSAMPLE_RATE = 192_000;
const PCM = ["-f", "f32le", "-ac", "1", "-ar", String(SAMPLE_RATE)];
const INTEGRATED = /Integrated loudness:\s+I:\s+(-?inf|-?\d+(?:\.\d+)?)\s+LUFS/u;
const QUIET_STYLE =
  /\b(?:whisper(?:s|ed|ing)?|hush(?:ed|es|ing)?|quiet(?:ly|er)?|soft(?:ly|er)?|flüster\p{L}*|fluester\p{L}*|leise[rns]?|gedämpft\p{L}*|gedaempft\p{L}*|sanft(?:e[rnms]?)?|fısıltı\p{L}*|fisilti\p{L}*|fısılda\p{L}*|fisilda\p{L}*|kısık|kisik|sessizce|yavaşça|yavasca|yumuşak|yumusak)\b|نجوا|زمزمه|آهسته|یواش/iu;

/** True when the delivery asks for a quieter line, in any of the app's languages. */
export const isQuietDelivery = (style: string): boolean => QUIET_STYLE.test(style);

const peakOf = (samples: Float32Array): number => {
  let peak = 0;
  for (const sample of samples) {
    peak = Math.max(peak, Math.abs(sample));
  }
  return peak;
};

const isSilent = (samples: Float32Array): boolean =>
  samples.length === 0 || peakOf(samples) < SILENCE_PEAK;

/** Repeats a short line for measurement only, then pads so the meter can finish. */
const forMeasure = (samples: Float32Array): Float32Array => {
  if (samples.length === 0) {
    return samples;
  }
  const least = Math.round(MEASURE_SECONDS * SAMPLE_RATE);
  const repeats = samples.length < least ? Math.ceil(least / samples.length) : 1;
  const spoken = samples.length * repeats;
  const pad = Math.round(MEASURE_PAD_SECONDS * SAMPLE_RATE);
  const measured = new Float32Array(spoken + pad);
  for (let index = 0; index < spoken; index += 1) {
    measured[index] = samples[index % samples.length] ?? 0;
  }
  return measured;
};

const parseIntegrated = (log: string): number => {
  const match = INTEGRATED.exec(log);
  const value = match?.[1];
  if (value === undefined) {
    throw new Error("ffmpeg did not measure the loudness of a line");
  }
  return value === "-inf" || value === "inf" ? Number.NEGATIVE_INFINITY : Number(value);
};

const measureLoudness = async (
  samples: Float32Array,
  signal: AbortSignal | undefined,
): Promise<number> => {
  const log = await readFfmpegLog(
    [...PCM, "-i", "pipe:0", "-af", "ebur128=peak=true", "-f", "null", "-"],
    { input: bytesOfFloats(forMeasure(samples)), signal },
  );
  return parseIntegrated(log);
};

const fitLength = (samples: Float32Array, length: number): Float32Array => {
  if (samples.length === length) {
    return samples;
  }
  const fitted = new Float32Array(length);
  fitted.set(samples.subarray(0, Math.min(samples.length, length)));
  return fitted;
};

const limitPeaks = (truePeakDb: number): string => {
  const limit = String(10 ** (truePeakDb / 20));
  return [
    `aresample=${String(OVERSAMPLE_RATE)}`,
    `alimiter=limit=${limit}:level=0:latency=1`,
    `aresample=${String(SAMPLE_RATE)}`,
  ].join(",");
};

const applyGain = async (
  samples: Float32Array,
  gainDb: number,
  truePeakDb: number,
  signal: AbortSignal | undefined,
): Promise<Float32Array> => {
  const filter = [`volume=${String(gainDb)}dB`, limitPeaks(truePeakDb)].join(",");
  const bytes = await runFfmpeg([...PCM, "-i", "pipe:0", "-af", filter, ...PCM, "pipe:1"], {
    input: bytesOfFloats(samples),
    signal,
  });
  return fitLength(floatsFromBytes(bytes), samples.length);
};

const targetOf = (style: string, { quietOffsetLu, targetLufs }: LineLoudness): number => {
  const target = targetLufs ?? LINE_LOUDNESS_LUFS;
  const offset = quietOffsetLu ?? QUIET_OFFSET_LU;
  return isQuietDelivery(style) ? target - offset : target;
};

/** Brings one line to the target loudness with constant gain, then limits true peaks. */
export const normalizeClip = async (
  clip: Clip,
  { loudness = {}, signal }: LoudnessTools = {},
): Promise<Clip> => {
  // Sound without words, such as a clip of street noise, keeps its level.
  if (clip.text === "" || isSilent(clip.samples)) {
    return clip;
  }
  const measured = await measureLoudness(clip.samples, signal);
  if (!Number.isFinite(measured) || measured <= SILENCE_LUFS) {
    return clip;
  }
  const samples = await applyGain(
    clip.samples,
    targetOf(clip.style, loudness) - measured,
    loudness.truePeakDb ?? LINE_TRUE_PEAK_DB,
    signal,
  );
  return { ...clip, samples };
};

/** Normalizes every line, including the end-card narration, with bounded concurrency. */
export const normalizeVoice = async (
  voice: { card: Clip; shots: readonly (readonly Clip[])[] },
  tools: LoudnessTools = {},
): Promise<{ card: Clip; shots: Clip[][] }> => {
  const lines = [...voice.shots.flat(), voice.card];
  const done: Clip[] = [];
  const failures: unknown[] = [];
  const stopOthers = new AbortController();
  const either = AbortSignal.any([stopOthers.signal, ...(tools.signal ? [tools.signal] : [])]);
  let next = 0;
  const work = async (): Promise<void> => {
    try {
      for (;;) {
        const index = next;
        next += 1;
        const clip = lines[index];
        if (!clip) {
          return;
        }
        done[index] = await normalizeClip(clip, { ...tools, signal: either });
      }
    } catch (error) {
      failures.push(error);
      stopOthers.abort();
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(LINES_AT_ONCE, Math.max(lines.length, 1)) }, work),
  );
  tools.signal?.throwIfAborted();
  if (failures.length > 0) {
    throw failures[0];
  }
  const take = (index: number): Clip => {
    const normalized = done[index];
    if (!normalized) {
      throw new Error("A line was not normalized");
    }
    return normalized;
  };
  let index = 0;
  return {
    card: take(lines.length - 1),
    shots: voice.shots.map((clips) => clips.map(() => take(index++))),
  };
};

/** Mixes to 16-bit only after levels are corrected, and never wraps a peak. */
export const toInt16 = (samples: Float32Array): Int16Array => {
  const pcm = new Int16Array(samples.length);
  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index] ?? 0));
    pcm[index] = Math.round(sample * 32_767);
  }
  return pcm;
};
