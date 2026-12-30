import { spawnSync } from "node:child_process";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
  }, 120_000);
});
