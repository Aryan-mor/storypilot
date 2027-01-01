import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { videoShotFilter } from "./camera";
import type { Clip } from "./clip";
import { runFfmpeg } from "./ffmpeg";
import { SAMPLE_RATE } from "./format";
import type { Reel } from "./reel";
import { renderReel } from "./render-reel";
import { buildTimeline } from "./timeline";

const FONTS = path.resolve(import.meta.dirname, "../assets/fonts");
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

const clip: Clip = {
  samples: new Float32Array(SAMPLE_RATE),
  spans: [],
  style: "calm",
  text: "One",
};

let folder: string;
let reel: Reel;

const render = (options: Parameters<typeof renderReel>[3]) =>
  renderReel(
    reel,
    { card: clip, shots: reel.shots.map(() => [clip]) },
    {
      fontsDir: FONTS,
      output: path.join(folder, "video.mp4"),
      workDir: path.join(folder, "work"),
    },
    options,
  );

describe.skipIf(!hasFfmpeg)("renderReel", () => {
  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), "storypilot-render-"));
    const image = path.join(folder, "picture.png");
    await runFfmpeg(["-f", "lavfi", "-i", "color=c=teal:s=108x192", "-frames:v", "1", image]);
    reel = {
      card: { options: [{ action: "comment", text: "Open it" }], question: "What now?" },
      language: "en",
      shots: [1, 2, 3, 4].map(() => ({ image, lines: ["One"], motion: "push_in" as const })),
    };
  });

  afterEach(async () => {
    await rm(folder, { force: true, recursive: true });
  });

  it("stops every process, so that its folder can be removed at once", async () => {
    const stop = new AbortController();
    const rendering = render({
      onPiece: () => {
        stop.abort();
      },
      signal: stop.signal,
    });

    await expect(rendering).rejects.toThrow("aborted");
    // Windows refuses this while a process still writes into the folder.
    await rm(path.join(folder, "work"), { recursive: true });
    await expect(stat(path.join(folder, "video.mp4"))).rejects.toThrow();
  }, 60_000);

  it("makes the video and reports each piece", async () => {
    const pieces: string[] = [];
    await render({
      onPiece: (done, total) => {
        pieces.push(`${String(done)} of ${String(total)}`);
      },
    });

    expect(pieces).toEqual(["1 of 5", "2 of 5", "3 of 5", "4 of 5", "5 of 5"]);
    expect((await stat(path.join(folder, "video.mp4"))).size).toBeGreaterThan(0);
    const show = ["-v", "error", "-select_streams", "v", "-show_entries", "frame=pict_type"];
    const probe = [...show, "-of", "csv=p=0", path.join(folder, "video.mp4")];
    const types = spawnSync("ffprobe", probe, { encoding: "utf8" }).stdout.match(/[IPB]/g);
    // Every frame of every piece is there.
    expect(types).toHaveLength(
      buildTimeline(
        reel.shots.map(() => [1]),
        1,
      ).totalFrames,
    );
    // A B-frame is softer than its neighbours, which shows as flicker.
    expect(types).not.toContain("B");
  }, 120_000);

  it("assembles video shots at 24 fps with punch_in and a blurred last-frame end card", async () => {
    const clipFile = path.join(folder, "shot.mp4");
    await runFfmpeg([
      "-f",
      "lavfi",
      "-i",
      "color=c=navy:s=704x1280:r=24",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=48000",
      "-t",
      "3",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      clipFile,
    ]);
    const image = path.join(folder, "picture.png");
    reel = {
      card: { title: "To be continued" },
      fps: 24,
      language: "en",
      shots: [
        { image, lines: ["One"], motion: "push_in", video: clipFile },
        { image, lines: ["Two"], motion: "punch_in", video: clipFile },
      ],
      subtitleStyle: "band",
    };
    await render({});
    const output = path.join(folder, "video.mp4");
    expect((await stat(output)).size).toBeGreaterThan(0);
    const probe = [
      "-v",
      "error",
      "-select_streams",
      "v",
      "-show_entries",
      "stream=width,height,r_frame_rate",
      "-of",
      "csv=p=0",
      output,
    ];
    expect(spawnSync("ffprobe", probe, { encoding: "utf8" }).stdout.trim()).toBe("1080,1920,24/1");
    const countProbe = [
      "-v",
      "error",
      "-select_streams",
      "v",
      "-show_entries",
      "frame=pict_type",
      "-of",
      "csv=p=0",
      output,
    ];
    const frames = spawnSync("ffprobe", countProbe, { encoding: "utf8" }).stdout.match(/[IPB]/g);
    const expected = buildTimeline(
      reel.shots.map(() => [1]),
      1,
      undefined,
      { fps: 24 },
    ).totalFrames;
    expect(frames).toHaveLength(expected);
  }, 120_000);

  it("never appends blind tpad freeze-padding to video shot filters", () => {
    const filter = videoShotFilter("static", 48);
    expect(filter).not.toContain("tpad");
    expect(filter).toContain("setpts=PTS-STARTPTS");
  });

  it("rejects a video shot shorter than its timeline window instead of padding", async () => {
    const shortClip = path.join(folder, "short.mp4");
    await runFfmpeg([
      "-f",
      "lavfi",
      "-i",
      "color=c=navy:s=704x1280:r=24",
      "-t",
      "0.5",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-pix_fmt",
      "yuv420p",
      shortClip,
    ]);
    const image = path.join(folder, "picture.png");
    reel = {
      card: { title: "To be continued" },
      fps: 24,
      language: "en",
      shots: [{ image, lines: ["One"], motion: "static", video: shortClip }],
      subtitleStyle: "band",
    };
    await expect(render({})).rejects.toThrow(/shorter than required/);
  }, 60_000);

  it("does not duplicate frame 0 when concatenating moving video pieces", async () => {
    const movingClip = path.join(folder, "moving.mp4");
    await runFfmpeg([
      "-f",
      "lavfi",
      "-i",
      "testsrc=size=176x320:rate=24:duration=3",
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-pix_fmt",
      "yuv420p",
      movingClip,
    ]);
    const image = path.join(folder, "picture.png");
    reel = {
      card: { title: "To be continued" },
      fps: 24,
      language: "en",
      shots: [{ image, lines: ["One"], motion: "static", video: movingClip }],
      subtitleStyle: "band",
    };
    await render({});
    const output = path.join(folder, "video.mp4");
    const raw = await runFfmpeg([
      "-v",
      "error",
      "-i",
      output,
      "-frames:v",
      "3",
      "-vf",
      "scale=64:64",
      "-f",
      "rawvideo",
      "-pix_fmt",
      "gray",
      "pipe:1",
    ]);
    const size = 64 * 64;
    const meanDiff = (a: number, b: number): number => {
      let total = 0;
      for (let i = 0; i < size; i += 1) {
        total += Math.abs((raw[a * size + i] ?? 0) - (raw[b * size + i] ?? 0));
      }
      return total / size;
    };
    const diff01 = meanDiff(0, 1);
    const diff12 = meanDiff(1, 2);
    expect(diff01).toBeGreaterThan(0.1);
    expect(diff01).toBeGreaterThan(diff12 * 0.5);
  }, 120_000);
  it("dips to black between two shots without shifting any frame, voice or subtitle", async () => {
    const videoOf = async (name: string, dip: boolean): Promise<string> => {
      reel = {
        ...reel,
        fps: 24,
        shots: reel.shots.map((shot, index) => (index === 2 ? { ...shot, dipBefore: dip } : shot)),
      };
      const output = path.join(folder, `${name}.mp4`);
      await renderReel(
        reel,
        { card: clip, shots: reel.shots.map(() => [clip]) },
        { fontsDir: FONTS, output, workDir: path.join(folder, name) },
      );
      return output;
    };
    const probe = (file: string, entries: string[]): string[] =>
      spawnSync("ffprobe", ["-v", "error", ...entries, "-of", "csv=p=0", file], {
        encoding: "utf8",
      })
        .stdout.trim()
        .split("\n");
    const frameCount = (file: string): number =>
      probe(file, ["-select_streams", "v", "-show_entries", "frame=pts_time"]).length;
    const lumaAt = async (file: string, frame: number): Promise<number> => {
      const raw = await runFfmpeg([
        "-v",
        "error",
        "-i",
        file,
        "-vf",
        `select=eq(n\\,${String(frame)}),scale=16:16`,
        "-frames:v",
        "1",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "gray",
        "pipe:1",
      ]);
      return raw.reduce((total, value) => total + value, 0) / raw.length;
    };

    const plain = await videoOf("plain", false);
    const dipped = await videoOf("dipped", true);

    const { shots } = buildTimeline(
      reel.shots.map(() => [1]),
      1,
      undefined,
      { fps: 24 },
    );
    const boundary = shots[2]?.start ?? 0;
    for (const name of ["voice.pcm", "subtitles.ass", "card.ass"]) {
      const [before, after] = await Promise.all([
        readFile(path.join(folder, "plain", name)),
        readFile(path.join(folder, "dipped", name)),
      ]);
      expect(after.equals(before)).toBe(true);
    }
    expect(frameCount(dipped)).toBe(frameCount(plain));
    expect(probe(dipped, ["-show_entries", "format=duration"])).toEqual(
      probe(plain, ["-show_entries", "format=duration"]),
    );
    expect(probe(dipped, ["-select_streams", "a", "-show_entries", "stream=duration"])).toEqual(
      probe(plain, ["-select_streams", "a", "-show_entries", "stream=duration"]),
    );
    // The last frame before the cut and the first one after it are black, the middle of a shot is not.
    expect(await lumaAt(dipped, boundary - 1)).toBeLessThan(20);
    expect(await lumaAt(dipped, boundary)).toBeLessThan(20);
    expect(await lumaAt(plain, boundary - 1)).toBeGreaterThan(40);
    expect(await lumaAt(dipped, boundary + 12)).toBeGreaterThan(40);
  }, 180_000);
});
