import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  assAlpha,
  assColor,
  assDocument,
  drawing,
  fitText,
  MIDDLE_CENTER,
  pill,
  place,
  plainText,
  SIDE_MARGIN,
  type Style,
} from "./ass";
import { coverFont } from "./cover-fonts";
import { runFfmpeg } from "./ffmpeg";
import { copyFonts } from "./fonts";
import { HEIGHT, WIDTH } from "./format";

/** The texts a finished cover shows, already resolved to what the user sees. */
export interface CoverTexts {
  episodeLabel: string;
  hook: string;
  title: string;
}

export interface CoverRenderOptions {
  fontsDir: string;
  /** Chooses the font and lets libass shape and join Persian on its own. */
  language: string;
  output: string;
  signal?: AbortSignal;
  /** Holds the pieces of the picture while it is made. */
  workDir: string;
}

/**
 * The Instagram profile grid shows roughly y 420..1500 of a 1920 cover, so every text stays a
 * little inside that, clear of a grid line or another app's own overlay.
 */
const SAFE_TOP = 460;
const SAFE_BOTTOM = 1460;
const PANEL = { alpha: 0x58, color: "#05050A" };
const EPISODE_LABEL = { maxLetters: 24, size: 56, textHeight: 70, y: SAFE_TOP + 70 };
const TITLE = { maxLetters: 16, size: 108, textHeight: 420, y: 860 };
const HOOK = { maxLetters: 30, size: 52, textHeight: 220, y: SAFE_BOTTOM - 140 };
const PANEL_TOP = SAFE_TOP - 20;
const PANEL_HEIGHT = SAFE_BOTTOM - PANEL_TOP;

const STYLE = (language: string): Style => ({
  alignment: MIDDLE_CENTER,
  bottomMargin: 0,
  fontName: coverFont(language).name,
  name: "Cover",
  size: 68,
});

const text = (y: number, size: number, body: string): string =>
  `{${place(y)}\\fs${String(size)}}${plainText(body)}`;

/** The ASS document a cover burns onto its background: a dark panel, then its three texts. */
export const coverDocument = (
  { episodeLabel, hook, title }: CoverTexts,
  language: string,
): string => {
  const panelLook = `\\bord0\\1c${assColor(PANEL.color)}\\1a${assAlpha(PANEL.alpha)}`;
  const panelWidth = WIDTH - 2 * SIDE_MARGIN;
  const events = [
    drawing(place(PANEL_TOP + PANEL_HEIGHT / 2), panelLook, pill(panelWidth, PANEL_HEIGHT, 48)),
    episodeLabel.trim() === "" ? "" : text(EPISODE_LABEL.y, EPISODE_LABEL.size, episodeLabel),
    title.trim() === "" ? "" : `{${place(TITLE.y)}}${fitText(title, TITLE)}`,
    hook.trim() === "" ? "" : `{${place(HOOK.y)}}${fitText(hook, HOOK)}`,
  ].filter((event) => event !== "");
  const window = { end: 1, start: 0 };
  return assDocument(
    STYLE(language),
    events.map((event) => ({ ...window, text: event })),
  );
};

/**
 * Scales and crops the background to fill 1080x1920, then burns its title, episode label and
 * hook on top with ffmpeg and libass. Re-run whenever the background or a text changes.
 */
export const renderCoverImage = async (
  background: string,
  texts: CoverTexts,
  { fontsDir, language, output, signal, workDir }: CoverRenderOptions,
): Promise<void> => {
  await mkdir(workDir, { recursive: true });
  await mkdir(path.dirname(path.resolve(output)), { recursive: true });
  // ffmpeg runs inside the work folder, so no filter holds a Windows path that needs escaping.
  await copyFonts(fontsDir, path.join(workDir, "fonts"));
  await writeFile(path.join(workDir, "cover.ass"), coverDocument(texts, language));
  const fill = `scale=${String(WIDTH)}:${String(HEIGHT)}:force_original_aspect_ratio=increase`;
  const crop = `crop=${String(WIDTH)}:${String(HEIGHT)}`;
  const burn = "ass=filename=cover.ass:fontsdir=fonts";
  await runFfmpeg(
    [
      "-i",
      path.resolve(background),
      "-frames:v",
      "1",
      "-vf",
      [fill, crop, burn].join(","),
      path.resolve(output),
    ],
    { cwd: workDir, signal },
  );
};
