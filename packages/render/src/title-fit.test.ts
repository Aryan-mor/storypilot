import { spawnSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SIDE_MARGIN } from "./ass";
import { cardDocument } from "./card";
import { runFfmpeg } from "./ffmpeg";
import { HEIGHT, WIDTH } from "./format";
import { textWidth } from "./glyph-width";
import { fitTitle } from "./title-fit";

const FONTS = path.resolve(import.meta.dirname, "../assets/fonts");
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
const MIN_SPAN = WIDTH * 0.6;
const PREFER_LOW = WIDTH * 0.75;
const PREFER_HIGH = WIDTH * 0.85;
const SAFE_WIDTH = WIDTH - 2 * SIDE_MARGIN;

const TITLES = [
  "پایان",
  "The End",
  "ادامه دارد",
  "To be continued",
  "The letter that came twenty years too late",
  "نامه‌ای که بیست سال دیر رسید و هنوز باز نشده",
] as const;

describe("title fitting", () => {
  it.each(TITLES)("keeps %s inside the safe width", (title) => {
    const fitted = fitTitle(title);
    expect(fitted.lines.length).toBeGreaterThan(0);
    expect(fitted.lines.length).toBeLessThanOrEqual(2);
    expect(fitted.size * fitted.lines.length).toBeLessThanOrEqual(700);
    for (const line of fitted.lines) {
      expect(textWidth(line, fitted.size) + 2 * fitted.outline).toBeLessThanOrEqual(SAFE_WIDTH);
    }
    const span = Math.max(...fitted.lines.map((line) => textWidth(line, fitted.size)));
    expect(span).toBeGreaterThanOrEqual(MIN_SPAN - 8);
  });

  it("puts a long title on two balanced lines when that makes it bigger", () => {
    const fitted = fitTitle("The letter that came twenty years too late");
    expect(fitted.lines).toHaveLength(2);
    const [first = "", second = ""] = fitted.lines;
    expect(Math.abs(textWidth(first, fitted.size) - textWidth(second, fitted.size))).toBeLessThan(
      WIDTH * 0.25,
    );
  });

  it("lets a short Persian title grow past the old size of 150", () => {
    expect(fitTitle("پایان").size).toBeGreaterThan(400);
    expect(fitTitle("پایان").lines).toEqual(["پایان"]);
  });
});

describe.skipIf(!hasFfmpeg)("rendered titles", () => {
  let folder: string;

  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), "storypilot-title-"));
    await mkdir(path.join(folder, "fonts"));
    await copyFile(
      path.join(FONTS, "Vazirmatn-ExtraBold.ttf"),
      path.join(folder, "fonts", "Vazirmatn-ExtraBold.ttf"),
    );
  });

  afterEach(async () => {
    await rm(folder, { force: true, recursive: true });
  });

  const measure = async (
    title: string,
  ): Promise<{ height: number; maxX: number; minX: number; width: number }> => {
    await writeFile(
      path.join(folder, "card.ass"),
      cardDocument({ title }, "en", { end: 1, start: 0 }),
    );
    const pixels = await runFfmpeg(
      [
        "-f",
        "lavfi",
        "-i",
        "color=c=0x120E1A:s=1080x1920:d=1",
        "-ss",
        "0.5",
        "-frames:v",
        "1",
        "-vf",
        "ass=filename=card.ass:fontsdir=fonts",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "rgb24",
        "-",
      ],
      { cwd: folder },
    );
    let minX = WIDTH;
    let maxX = -1;
    let minY = HEIGHT;
    let maxY = -1;
    for (let y = 0; y < HEIGHT; y += 1) {
      for (let x = 0; x < WIDTH; x += 1) {
        const at = (y * WIDTH + x) * 3;
        const delta =
          Math.abs((pixels[at] ?? 0) - 0x12) +
          Math.abs((pixels[at + 1] ?? 0) - 0x0e) +
          Math.abs((pixels[at + 2] ?? 0) - 0x1a);
        if (delta > 30) {
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
      }
    }
    return { height: maxY - minY + 1, maxX, minX, width: maxX - minX + 1 };
  };

  it.each(TITLES)(
    "renders %s across the frame without clipping",
    async (title) => {
      const box = await measure(title);
      expect(box.minX).toBeGreaterThanOrEqual(SIDE_MARGIN);
      expect(box.maxX).toBeLessThanOrEqual(WIDTH - SIDE_MARGIN);
      expect(box.width).toBeGreaterThanOrEqual(MIN_SPAN - 12);
      expect(box.width).toBeLessThanOrEqual(SAFE_WIDTH);
      expect(box.height).toBeLessThanOrEqual(700);
      if (
        fitTitle(title).lines.length === 1 &&
        textWidth(title, fitTitle(title).size) >= PREFER_LOW
      ) {
        expect(box.width).toBeGreaterThanOrEqual(PREFER_LOW - 24);
        expect(box.width).toBeLessThanOrEqual(PREFER_HIGH + 24);
      }
    },
    30_000,
  );
});
