import { SAMPLE_RATE } from "./format";

/** A stretch of sound, in samples. `end` is the first sample after it. */
export interface Span {
  end: number;
  start: number;
}

const FRAME = SAMPLE_RATE / 100;
/** About -38 dB of full scale. */
const SILENCE_PEAK = 412 / 32_768;
const MIN_PAUSE_FRAMES = 12;
/** Shorter sounds are clicks between two parts of one pause. */
const MIN_SOUND_FRAMES = 5;

const isLoud = (samples: Float32Array, frame: number): boolean =>
  samples.subarray(frame * FRAME, (frame + 1) * FRAME).some((s) => Math.abs(s) >= SILENCE_PEAK);

const loudRuns = (samples: Float32Array): Span[] => {
  const runs: Span[] = [];
  for (let frame = 0; frame * FRAME < samples.length; frame += 1) {
    if (!isLoud(samples, frame)) {
      continue;
    }
    const last = runs.at(-1);
    if (last && frame - last.end < MIN_PAUSE_FRAMES) {
      last.end = frame + 1;
    } else {
      runs.push({ end: frame + 1, start: frame });
    }
  }
  return runs;
};

/** The parts of a recording where someone speaks, split at every pause. */
export const findSpeech = (samples: Float32Array): Span[] =>
  loudRuns(samples)
    .filter(({ end, start }) => end - start >= MIN_SOUND_FRAMES)
    .map(({ end, start }) => ({
      end: Math.min(end * FRAME, samples.length),
      start: start * FRAME,
    }));
