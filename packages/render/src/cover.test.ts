import { spawnSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { coverDocument, renderCoverImage, type CoverTexts } from "./cover";
import { runFfmpeg } from "./ffmpeg";

const FONTS = path.resolve(import.meta.dirname, "../assets/fonts");
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

const TEXTS: CoverTexts = {
  episodeLabel: "Episode 1",
  hook: "It all begins here.",
  title: "The Letter",
};

describe("coverDocument", () => {
  it("places the title, the episode label and the hook", () => {
    const document = coverDocument(TEXTS, "en");
    expect(document).toContain("The Letter");
    expect(document).toContain("Episode 1");
    expect(document).toContain("It all begins here.");
  });

  it("leaves out a text that was never given", () => {
    const document = coverDocument({ ...TEXTS, hook: "" }, "en");
    expect(document.match(/Dialogue:/gu)).toHaveLength(3);
  });

  it("uses Vazirmatn for both Persian and Latin, since it covers both", () => {
    expect(coverDocument(TEXTS, "fa")).toContain("Vazirmatn ExtraBold");
    expect(coverDocument(TEXTS, "en")).toContain("Vazirmatn ExtraBold");
  });
});

let folder: string;

describe.skipIf(!hasFfmpeg)("renderCoverImage", () => {
  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), "storypilot-cover-"));
  });

  afterEach(async () => {
    await rm(folder, { force: true, recursive: true });
  });

  it("fills 1080x1920 with the background and burns the texts on it", async () => {
    const background = path.join(folder, "background.png");
    await runFfmpeg(["-f", "lavfi", "-i", "color=c=teal:s=600x600", "-frames:v", "1", background]);
    const output = path.join(folder, "cover.png");

    await renderCoverImage(background, TEXTS, {
      fontsDir: FONTS,
      language: "en",
      output,
      workDir: path.join(folder, "work"),
    });

    const probe = [
      "-v",
      "error",
      "-select_streams",
      "v",
      "-show_entries",
      "stream=width,height",
      "-of",
      "csv=p=0",
      output,
    ];
    expect(spawnSync("ffprobe", probe, { encoding: "utf8" }).stdout.trim()).toBe("1080,1920");
  }, 30_000);
});
