import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { floatsFromBytes, type Clip } from "./clip";
import { runFfmpeg } from "./ffmpeg";
import { SAMPLE_RATE } from "./format";
import { prepareClip, type PreparedClip } from "./prepare-clip";
import { countFrames } from "./probe";
import type { Reel } from "./reel";
import { renderReel } from "./render-reel";
import { reelTimeline } from "./timeline";

const FONTS = path.resolve(import.meta.dirname, "../assets/fonts");
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
const FPS = 24;

let folder: string;

const file = (name: string): string => path.join(folder, name);

const tone = (name: string): Clip => ({
  samples: Float32Array.from({ length: SAMPLE_RATE }, (_, at) => 0.4 * Math.sin(at / 20)),
  spans: [{ end: SAMPLE_RATE, start: 0 }],
  style: "calm",
  text: name,
});

const asClip = ({ samples, spans }: PreparedClip, text: string): Clip => ({
  samples,
  spans,
  style: "",
  text,
});

const loudness = (samples: Float32Array, fromSeconds: number): number => {
  const from = Math.round(fromSeconds * SAMPLE_RATE);
  return Math.max(...samples.subarray(from, from + SAMPLE_RATE / 10).map(Math.abs));
};

describe.skipIf(!hasFfmpeg)("clips with their own sound", () => {
  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), "storypilot-clips-"));
    // Tall, 24 frames a second, and heard only after one second.
    await runFfmpeg([
      ...["-f", "lavfi", "-i", "testsrc=size=270x480:rate=24:duration=3"],
      ...["-f", "lavfi", "-i", "aevalsrc='if(gt(t,1),0.5*sin(2*PI*440*t),0)':d=3"],
      ...["-c:v", "libx264", "-c:a", "aac", "-shortest", file("sound.mp4")],
    ]);
    // Wide, 30 frames a second, and no sound at all.
    await runFfmpeg([
      ...["-f", "lavfi", "-i", "testsrc=size=480x270:rate=30:duration=2"],
      ...["-c:v", "libx264", file("mute.mp4")],
    ]);
  });

  afterEach(async () => {
    await rm(folder, { force: true, maxRetries: 3, recursive: true });
  });

  const cut = (name: string, output: string, startSeconds = 0, endSeconds?: number) =>
    prepareClip({
      endSeconds,
      file: file(name),
      fps: FPS,
      output: file(output),
      startSeconds,
    });

  it("trims a clip to whole frames with sound of the same length", async () => {
    const prepared = await cut("sound.mp4", "a.mp4", 0.5, 2.5);

    expect(prepared.frames).toBe(48);
    expect(prepared.samples).toHaveLength(2 * SAMPLE_RATE);
    // The tone began at one second of the clip, half a second after the cut.
    expect(prepared.spans[0]?.start).toBeCloseTo(SAMPLE_RATE / 2, -4);
  }, 60_000);

  it("gives a clip without sound silence, and refuses a trim past its end", async () => {
    const prepared = await cut("mute.mp4", "b.mp4");

    expect(prepared.frames).toBe(48);
    expect(prepared.samples.every((sample) => sample === 0)).toBe(true);
    await expect(cut("mute.mp4", "c.mp4", 1.8)).rejects.toThrow("trimmed");
  }, 60_000);

  it("puts clips between picture shots, with their sound at their start and subtitles", async () => {
    const image = file("picture.png");
    await runFfmpeg(["-f", "lavfi", "-i", "color=c=teal:s=108x192", "-frames:v", "1", image]);
    const first = await cut("sound.mp4", "a.mp4", 0.5, 2.5);
    const second = await cut("mute.mp4", "b.mp4");
    const reel: Reel = {
      card: { options: [{ action: "comment", text: "Open it" }], question: "What now?" },
      fps: FPS,
      language: "en",
      shots: [
        { image, lines: ["Before"], motion: "static" },
        {
          clipFrames: first.frames,
          image,
          lines: ["Who is there"],
          motion: "static",
          video: file("a.mp4"),
        },
        { clipFrames: second.frames, image, lines: [], motion: "static", video: file("b.mp4") },
      ],
    };
    const voice = {
      card: tone("What now"),
      shots: [[tone("Before")], [asClip(first, "Who is there")], [asClip(second, "")]],
    };

    await renderReel(reel, voice, {
      fontsDir: FONTS,
      output: file("video.mp4"),
      workDir: file("work"),
    });

    const timeline = reelTimeline(reel, voice);
    const clipStart = (timeline.shots[1]?.start ?? 0) / FPS;
    expect(await countFrames(file("video.mp4"))).toBe(timeline.totalFrames);
    const heard = floatsFromBytes(
      await runFfmpeg([
        ...["-i", file("video.mp4"), "-vn", "-ac", "1", "-ar", String(SAMPLE_RATE)],
        ...["-f", "f32le", "pipe:1"],
      ]),
    );
    expect(loudness(heard, clipStart + 0.2)).toBeLessThan(0.02);
    expect(loudness(heard, clipStart + 0.9)).toBeGreaterThan(0.05);
    const subtitles = await readFile(file("work/subtitles.ass"), "utf8");
    const line = subtitles.split("\n").find((row) => row.includes("Who is there")) ?? "";
    const [, start = "", end = ""] = line.split(",");
    expect(start).not.toBe("");
    expect(end > start).toBe(true);
  }, 120_000);
});
