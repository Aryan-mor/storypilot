import { describe, expect, it } from "vitest";
import { countLetters, matchSpeech } from "./match-speech";

/** Measured in a real Persian recording of these lines, in hundredths of a second. */
const SPANS = [
  [14, 65],
  [183, 359],
  [439, 501],
  [589, 662],
  [721, 887],
  [955, 1068],
  [1143, 1193],
  [1239, 1298],
  [1381, 1499],
  [1524, 1642],
].map(([start = 0, end = 0]) => ({ end, start }));
const LINES = [
  "سلام. این نامه بیست سال دیر رسیده.",
  "بیست سال؟ از طرف کیه؟",
  "اسم فرستنده رو ننوشته. به نظرت بازش کنم؟",
  "بازش کن. من کنارتم.",
  "باورم نمی‌شه. این دست‌خط خودمه!",
];

const spansOf = (...lengths: number[]) => lengths.map((end) => ({ end, start: 0 }));

describe("matchSpeech", () => {
  it("finds the lines of a real recording, though the longest pause is inside a line", () => {
    const starts = matchSpeech(SPANS, LINES)?.map(([first]) => first?.start);
    expect(starts).toEqual([14, 439, 721, 1143, 1381]);
  });

  it("gives everything to a single text", () => {
    expect(matchSpeech(SPANS, ["سلام"])).toEqual([SPANS]);
  });

  it("does not guess between two pauses that fit about as well", () => {
    expect(matchSpeech(spansOf(47, 6, 47), ["aaaa", "bbbb"])).toBeUndefined();
  });

  it("does not use a pause that is far from the end of the line", () => {
    expect(matchSpeech(spansOf(20, 80), ["aaaa", "bbbb"])).toBeUndefined();
  });

  it("needs a pause between lines", () => {
    expect(matchSpeech(spansOf(100), ["aaaa", "bbbb"])).toBeUndefined();
    expect(matchSpeech([], ["aaaa"])).toBeUndefined();
  });

  it("does not count joiners, spaces and punctuation", () => {
    expect(countLetters("نمی‌شه، نه!")).toBe(7);
  });
});
