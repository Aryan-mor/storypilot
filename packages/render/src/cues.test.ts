import { describe, expect, it } from "vitest";
import { chunkWords, lineCues, splitSentences } from "./cues";
import { SAMPLE_RATE } from "./format";

const clipOf = (text: string, ...spans: [number, number][]) => ({
  samples: new Float32Array(),
  style: "",
  spans: spans.map(([start, end]) => ({ end: end * SAMPLE_RATE, start: start * SAMPLE_RATE })),
  text,
});

describe("subtitles of a line", () => {
  it("splits into even groups of up to four words", () => {
    const sizes = (words: number) =>
      chunkWords(Array.from({ length: words }, () => "x").join(" ")).map(
        (c) => c.split(" ").length,
      );
    expect(sizes(1)).toEqual([1]);
    expect(sizes(4)).toEqual([4]);
    expect(sizes(5)).toEqual([3, 2]);
    expect(sizes(9)).toEqual([3, 3, 3]);
  });

  it("knows Persian sentence ends", () => {
    expect(splitSentences("بیست سال؟ از طرف کیه؟")).toEqual(["بیست سال؟", "از طرف کیه؟"]);
  });

  it("starts each sentence when it is spoken", () => {
    const clip = clipOf("Hey. We are so very late now.", [0, 0.3], [1, 3]);
    const cues = lineCues(clip, 10, 20);
    expect(cues.map(({ text }) => text)).toEqual(["Hey.", "We are so", "very late now."]);
    expect(cues.map(({ start }) => start)).toEqual([10, 11, expect.closeTo(11.78, 1)]);
    expect(cues[0]?.end).toBe(11);
    expect(cues.at(-1)?.end).toBeCloseTo(13.4);
  });

  it("never stays longer than its picture", () => {
    expect(lineCues(clipOf("Hi there", [0, 1]), 0, 1.1).at(-1)?.end).toBe(1.1);
  });
});
