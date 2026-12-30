import { describe, expect, it } from "vitest";
import { buildTimeline } from "./timeline";

describe("buildTimeline", () => {
  it("keeps a picture for all its lines and starts the next one on a whole frame", () => {
    const { card, shots, totalFrames } = buildTimeline([[2, 3], [1]], 6);
    expect(shots.map(({ frames }) => frames)).toEqual([174, 75]);
    expect(shots[0]?.lineStarts).toEqual([0.15, expect.closeTo(2.45)]);
    expect(shots[1]?.lineStarts).toEqual([expect.closeTo(5.95)]);
    expect(card).toMatchObject({ frames: 204, start: 249 });
    expect(totalFrames).toBe(453);
  });

  it("shows a picture without lines and a short card long enough to read", () => {
    const { card, shots } = buildTimeline([[]], 1);
    expect(shots[0]).toEqual({ frames: 75, lineStarts: [], start: 0 });
    expect(card.frames).toBe(150);
  });

  it("starts a continuation card after about one second", () => {
    const usual = buildTimeline([[2]], 4);
    const continued = buildTimeline([[2]], 4, 1);
    expect(usual.card.lineStarts[0]).toBeCloseTo(usual.card.start / 30 + 0.3);
    expect(continued.card.lineStarts[0]).toBeCloseTo(continued.card.start / 30 + 1);
    expect(continued.card.frames).toBeGreaterThan(usual.card.frames);
  });

  it("makes a longer video from longer clips and leaves a shorter timeline unchanged", () => {
    const english = buildTimeline([[2], [1]], 6);
    const persian = buildTimeline([[4], [3]], 8);
    expect(persian.totalFrames).toBeGreaterThan(english.totalFrames);
    expect(buildTimeline([[2], [1]], 6)).toEqual(english);
  });
});
