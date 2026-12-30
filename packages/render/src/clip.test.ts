import { describe, expect, it } from "vitest";
import { cutClip } from "./clip";
import { SAMPLE_RATE } from "./format";
import { findSpeech } from "./speech";

const seconds = (length: number, level: number) =>
  Array.from({ length: length * SAMPLE_RATE }, () => level);
const QUIET = 50 / 32_768;
const LOUD = 9000 / 32_768;

const recording = Float32Array.from([
  ...seconds(0.5, QUIET),
  ...seconds(1, LOUD),
  ...seconds(1, QUIET),
  ...seconds(0.02, LOUD),
  ...seconds(0.5, QUIET),
  ...seconds(0.5, LOUD),
  ...seconds(0.05, QUIET),
  ...seconds(0.5, LOUD),
  ...seconds(0.4, QUIET),
]);
const inSeconds = (samples: number) => samples / SAMPLE_RATE;

describe("a recording", () => {
  const spans = findSpeech(recording);

  it("is split at pauses, not at clicks or the gaps inside words", () => {
    const found = spans.map(({ end, start }) => [inSeconds(start), inSeconds(end)]);
    expect(found).toEqual([
      [0.5, 1.5],
      [3.02, 4.07],
    ]);
  });

  it("becomes a clip with short edges and a short pause", () => {
    const clip = cutClip(recording, spans, "One. Two.");
    expect(inSeconds(clip.samples.length)).toBeCloseTo(0.04 + 1 + 0.35 + 1.05 + 0.04);
    expect(clip.spans.map(({ start }) => clip.samples[start])).toEqual([LOUD, LOUD]);
    expect(clip.spans.map(({ start }) => clip.samples[start - 1])).toEqual([QUIET, QUIET]);
  });
});
