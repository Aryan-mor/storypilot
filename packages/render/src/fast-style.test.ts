import { describe, expect, it } from "vitest";
import { shotFilter } from "./camera";
import { lineCues } from "./cues";
import { SAMPLE_RATE } from "./format";
import { soundFilter } from "./sound";
import { subtitlesDocument } from "./subtitles";
import { buildTimeline } from "./timeline";

describe("fast-style render building blocks", () => {
  it("builds punch_in, framing crops with unsharp, and flashback grading in camera filters", () => {
    const punch = shotFilter("punch_in", 90, { framing: "closeup", pace: "fast" });
    expect(punch).toContain("crop=w=iw/1.6500");
    expect(punch).toContain("unsharp=3:3:0.5:3:3:0.0");
    expect(punch).toContain("min(1,");

    const fb = shotFilter("push_in", 90, { flashback: true, framing: "wide", pace: "fast" });
    expect(fb).toContain("eq=saturation=0.45");
    expect(fb).toContain("vignette=PI/4");
  });

  it("moves fast camera views toward the lower picture to keep faces above subtitles", () => {
    const top = (filter: string): string => /:y0='([^']*)'/.exec(filter)?.[1] ?? "";
    for (const motion of ["push_in", "punch_in", "pan_left", "pan_right"] as const) {
      expect(top(shotFilter(motion, 90, { framing: "closeup", pace: "fast" }))).not.toMatch(/\/2$/);
      expect(top(shotFilter(motion, 90, { framing: "closeup", pace: "fast" }))).toMatch(
        /^\(H-H\/.+\)$/,
      );
      expect(top(shotFilter(motion, 90, { framing: "insert", pace: "fast" }))).toMatch(/\/2$/);
      expect(top(shotFilter(motion, 90, { pace: "standard" }))).toMatch(/\/2$/);
    }
  });

  it("uses tighter shot pacing and configurable lineGapMs in buildTimeline", () => {
    const fast = buildTimeline([[1.2, 1.2]], 3, 0.3, { lineGapMs: 150, pace: "fast" });
    const standard = buildTimeline([[1.2, 1.2]], 3, 0.3, { lineGapMs: 300, pace: "standard" });
    expect(fast.shots[0]?.lineStarts[0]).toBeCloseTo(0.08);
    expect(fast.shots[0]?.lineStarts[1]).toBeCloseTo(1.43);
    expect(fast.totalFrames).toBeLessThan(standard.totalFrames);
  });

  it("emits sentence-by-sentence cues in sentence mode", () => {
    const clip = {
      samples: new Float32Array(),
      spans: [
        { end: 1.8 * SAMPLE_RATE, start: 0 },
        { end: 2.8 * SAMPLE_RATE, start: 1.9 * SAMPLE_RATE },
      ],
      style: "urgent",
      text: "در را باز کن همین الان! وقت نداریم.",
    };
    const cues = lineCues(clip, 0, 4, { mode: "sentences" });
    expect(cues.map(({ text }) => text)).toEqual(["در را باز کن همین الان!", "وقت نداریم."]);
  });

  it("draws white-band subtitles on layer 0+1 and flashback top captions on layer 2", () => {
    const doc = subtitlesDocument(
      [{ end: 2, start: 0.2, text: "هیچ‌کس نباید بفهمه." }],
      undefined,
      {
        flashbacks: [{ end: 3, start: 0, text: "یک سال قبل" }],
        style: "band",
      },
    );
    expect(doc).toContain("Dialogue: 0,");
    expect(doc).toContain("\\p1");
    expect(doc).toContain("Dialogue: 1,");
    expect(doc).toContain("هیچ‌کس نباید بفهمه.");
    expect(doc).toContain("Dialogue: 2,");
    expect(doc).toContain("یک سال قبل");
  });

  it.each([
    { centerY: 1642, text: "هیچ‌کس نباید بفهمه." },
    { centerY: 1604, text: "اسم جدید. قیافه‌ی جدید. هیچ‌کس نباید بفهمه." },
    { centerY: undefined, text: "one two three four five six seven eight nine ten eleven twelve" },
  ])(
    "puts the white band below the faces and above the Reels controls: $text",
    ({ centerY, text }) => {
      const doc = subtitlesDocument([{ end: 2, start: 0.2, text }], undefined, { style: "band" });
      const top = Number(/\\an7\\pos\(0,(\d+)\)/.exec(doc)?.[1]);
      const height = Number(/m 0 0 l \d+ 0 l \d+ (\d+)/.exec(doc)?.[1]);
      const textY = Number(/\\an5\\pos\(\d+,(\d+)\)/.exec(doc)?.[1]);
      expect(top).toBeGreaterThan(1400);
      expect(top + height).toBe(1700);
      expect(top + height).toBeLessThanOrEqual(1720);
      expect(textY).toBe(Math.round(top + height / 2));
      if (centerY !== undefined) {
        expect(textY).toBe(centerY);
      }
    },
  );

  it("mixes ducked music and delayed SFX into loudnorm=-14", () => {
    const filter = soundFilter(30, true, [
      { file: "whoosh.ogg", start: 4.5 },
      { file: "shock.ogg", start: 12 },
    ]);
    expect(filter).toContain("sidechaincompress");
    expect(filter).toContain("[3:a]");
    expect(filter).toContain("adelay=4500|4500");
    expect(filter).toContain("[4:a]");
    expect(filter).toContain("adelay=12000|12000");
    expect(filter).toContain(
      "amix=inputs=4:normalize=0:duration=first,loudnorm=I=-14:TP=-1:LRA=11[sound]",
    );
  });
});
