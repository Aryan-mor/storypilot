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

  it("makes a longer video from longer clips and leaves a shorter timeline unchanged", () => {
    const english = buildTimeline([[2], [1]], 6);
    const persian = buildTimeline([[4], [3]], 8);
    expect(persian.totalFrames).toBeGreaterThan(english.totalFrames);
    expect(buildTimeline([[2], [1]], 6)).toEqual(english);
  });
});
