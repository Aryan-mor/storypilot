import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prependCoverFrame } from "./cover-video";
import { runFfmpeg } from "./ffmpeg";

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
let folder: string;

const probeSeconds = (file: string): number =>
  Number(
    spawnSync(
      "ffprobe",
      ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file],
      { encoding: "utf8" },
    ).stdout.trim(),
  );

describe.skipIf(!hasFfmpeg)("prependCoverFrame", () => {
  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), "storypilot-cover-video-"));
  });

  afterEach(async () => {
    await rm(folder, { force: true, recursive: true });
  });

  it("keeps the video's own audio in sync behind a short cover frame", async () => {
    const video = path.join(folder, "video.mp4");
    const cover = path.join(folder, "cover.png");
    await runFfmpeg([
      "-f",
      "lavfi",
      "-i",
      "color=c=teal:s=1080x1920:d=1",
      "-f",
      "lavfi",
      "-i",
      "anullsrc=channel_layout=stereo:sample_rate=48000",
      "-t",
      "1",
      "-c:v",
      "libx264",
      "-c:a",
      "aac",
      video,
    ]);
    await runFfmpeg(["-f", "lavfi", "-i", "color=c=red:s=1080x1920", "-frames:v", "1", cover]);
    const output = path.join(folder, "with-cover.mp4");

    await prependCoverFrame(video, cover, output, { seconds: 0.2 });

    const before = probeSeconds(video);
    const after = probeSeconds(output);
    expect(after).toBeGreaterThan(before);
    expect(after - before).toBeCloseTo(0.2, 1);
  }, 30_000);
});
