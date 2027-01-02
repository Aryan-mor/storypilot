import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { shotFilter } from "./camera";
import { runFfmpeg } from "./ffmpeg";
import { cameraPath } from "./follow-camera";
import { HEIGHT, WIDTH } from "./format";
import type { Face } from "./reel";

const left: Face = { height: 0.1, width: 0.18, x: 0.1, y: 0.3 };
const right: Face = { height: 0.1, width: 0.18, x: 0.7, y: 0.3 };

const pathOf = (faces: readonly (Face | null)[], lineStarts: readonly number[], frames = 90) =>
  cameraPath({ faces, fps: 30, frames, lineStarts });

describe("cameraPath", () => {
  it("is not there when no speaker is to be seen", () => {
    expect(pathOf([null, null], [5, 40])).toBeNull();
    expect(pathOf([], [])).toBeNull();
  });

  it("glides from the whole picture to a speaker and on to the next one", () => {
    const stops = pathOf([left, right], [5, 150], 300) ?? [];

    expect(stops.map(({ frame }) => frame)).toEqual([0, 78, 145, 223, 299]);
    expect(stops[0]?.view).toEqual({ left: 0, size: 1, top: 0 });
    // On the left face, then on the right one, closer than the whole picture.
    expect(stops[1]?.view.left).toBe(0);
    expect(stops[4]?.view.left).toBeCloseTo(1 - 1 / 1.6 / 1.05, 1);
    expect(stops.every(({ view }) => view.size <= 1 && view.left + view.size <= 1.000001)).toBe(
      true,
    );
  });

  it("goes only part of the way in a short shot, and never faster", () => {
    const stops = pathOf([left], [0], 40) ?? [];

    expect(stops.map(({ frame }) => frame)).toEqual([0, 39]);
    // Half the time of a whole glide, so half of the way.
    expect(stops[1]?.view.size).toBeCloseTo(1 - (1 - 1 / 1.6 / 1.05) / 2);
  });

  it("takes its time in a long shot and then keeps coming closer", () => {
    const small: Face = { height: 0.02, width: 0.04, x: 0.5, y: 0.5 };
    const stops = pathOf([small, small], [5, 150], 300) ?? [];

    expect(stops.map(({ frame }) => frame)).toEqual([0, 78, 299]);
    expect(stops[1]?.view.size).toBeCloseTo(1 / 1.6);
    expect(stops[2]?.view.size).toBeCloseTo(1 / 1.6 / 1.05);
  });

  it("goes back to the whole picture for a line of somebody who is not seen", () => {
    const stops = pathOf([left, null], [5, 150], 300) ?? [];

    expect(stops.at(-2)?.view).toEqual({ left: 0, size: 1, top: 0 });
  });
});

describe("a camera that follows the speaker", () => {
  let folder: string;

  beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), "follow-"));
  });

  afterAll(async () => {
    await rm(folder, { force: true, recursive: true });
  });

  it("puts the face of the speaker in the middle of the screen, above the subtitles", async () => {
    const face: Face = { height: 0.15, width: 0.2, x: 0.4, y: 0.3 };
    const picture = path.join(folder, "picture.png");
    const box = `drawbox=x=${String(face.x * WIDTH)}:y=${String(face.y * HEIGHT)}:w=${String(face.width * WIDTH)}:h=${String(face.height * HEIGHT)}:color=white:t=fill`;
    await runFfmpeg([
      "-f",
      "lavfi",
      "-i",
      `color=c=black:s=${String(WIDTH)}x${String(HEIGHT)},${box}`,
      "-frames:v",
      "1",
      picture,
    ]);
    const stops = cameraPath({
      faces: [face],
      fps: 30,
      frames: 120,
      lineStarts: [0],
    });

    const frames = await runFfmpeg([
      "-i",
      picture,
      "-vf",
      `${shotFilter("static", 120, { path: stops })},trim=start_frame=119,format=gray`,
      "-frames:v",
      "1",
      "-f",
      "rawvideo",
      "-",
    ]);
    const pixels = frames.subarray(-WIDTH * HEIGHT);

    const white: { x: number; y: number }[] = [];
    for (let at = 0; at < pixels.length; at += 1) {
      if ((pixels[at] ?? 0) > 128) {
        white.push({ x: at % WIDTH, y: Math.floor(at / WIDTH) });
      }
    }
    const mean = (values: number[]) =>
      values.reduce((sum, value) => sum + value, 0) / values.length;
    const heights = white.map(({ y }) => y);
    expect(mean(white.map(({ x }) => x)) / WIDTH).toBeCloseTo(0.5, 1);
    expect(mean(heights) / HEIGHT).toBeCloseTo(0.36, 1);
    // 0.15 of the picture grows to about 0.2 of the screen, and the drift adds a little.
    expect((Math.max(...heights) - Math.min(...heights)) / HEIGHT).toBeCloseTo(0.21, 1);
  }, 120_000);
});
