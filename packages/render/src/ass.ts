import { HEIGHT, WIDTH } from "./format";

/** Advanced SubStation (ASS): the text format that ffmpeg draws into the video. */

const FONT = "Vazirmatn ExtraBold";
const TEXT_COLOR = "#FFFFFF";
const OUTLINE_COLOR = "#1B1424";
const SHADOW_ALPHA = 0x70;
export const OUTLINE = 7;
export const SHADOW = 3;
export const SIDE_MARGIN = 90;
export const STYLE_SIZE = 68;
/** Makes libass find right-to-left lines itself, so Persian punctuation lands on the left. */
const AUTO_DIRECTION = -1;

export const BOTTOM_CENTER = 2;
export const MIDDLE_CENTER = 5;
export const TOP_CENTER = 8;

export interface Style {
  alignment: number;
  bottomMargin: number;
  name: string;
  size: number;
}

export interface TextEvent {
  end: number;
  layer?: number | undefined;
  start: number;
  text: string;
}

const hexByte = (value: number): string => value.toString(16).padStart(2, "0").toUpperCase();

/** `#RRGGBB` as `&HAABBGGRR`. An alpha of 0 is opaque. */
export const assColor = (color: string, alpha = 0): string =>
  `&H${hexByte(alpha)}${color.slice(5, 7)}${color.slice(3, 5)}${color.slice(1, 3)}`.toUpperCase();

export const assAlpha = (alpha: number): string => `&H${hexByte(alpha)}&`;

const assTime = (seconds: number): string => {
  const centis = Math.max(0, Math.round(seconds * 100));
  const pad = (value: number): string => String(value).padStart(2, "0");
  const minutes = Math.floor(centis / 6000);
  return `${String(Math.floor(minutes / 60))}:${pad(minutes % 60)}:${pad(Math.floor(centis / 100) % 60)}.${pad(centis % 100)}`;
};

/** ASS has no way to write braces and backslashes as text, so they become look-alikes. */
export const plainText = (text: string): string =>
  text
    .replaceAll("{", "(")
    .replaceAll("}", ")")
    .replaceAll("\\", "/")
    .trim()
    .replaceAll(/\s+/gu, " ");

const fillLines = (words: readonly string[], maxLetters: number): string[] => {
  const lines: string[] = [];
  for (const word of words) {
    const longer = `${lines.at(-1) ?? ""} ${word}`.trim();
    if (lines.length > 0 && longer.length <= maxLetters) {
      lines[lines.length - 1] = longer;
    } else {
      lines.push(word);
    }
  }
  return lines;
};

/**
 * Breaks a text into as few lines as `maxLetters` allows, about equally long, for placed text that
 * ASS does not wrap inside its panel.
 */
export const wrapText = (text: string, maxLetters: number): string => {
  const words = plainText(text).split(" ");
  let lines = fillLines(words, maxLetters);
  for (let limit = maxLetters - 1; limit > 0; limit -= 1) {
    const narrower = fillLines(words, limit);
    if (narrower.length > lines.length) {
      break;
    }
    lines = narrower;
  }
  return lines.join(String.raw`\N`);
};

const styleRow = ({ alignment, bottomMargin, name, size }: Style): string => {
  const colors = [
    assColor(TEXT_COLOR),
    assColor(TEXT_COLOR),
    assColor(OUTLINE_COLOR),
    assColor("#000000", SHADOW_ALPHA),
  ];
  const plainLook = [0, 0, 0, 0, 100, 100, 0, 0, 1];
  const margins = [SIDE_MARGIN, SIDE_MARGIN, bottomMargin];
  return [
    name,
    FONT,
    size,
    ...colors,
    ...plainLook,
    OUTLINE,
    SHADOW,
    alignment,
    ...margins,
    AUTO_DIRECTION,
  ].join(",");
};

/** A document whose texts share one style. Later events are drawn on top. */
export const assDocument = (style: Style, events: readonly TextEvent[]): string =>
  `${[
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${String(WIDTH)}`,
    `PlayResY: ${String(HEIGHT)}`,
    "WrapStyle: 0",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: ${styleRow(style)}`,
    "",
    "[Events]",
    "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ...events.map(
      ({ end, layer = 0, start, text }) =>
        `Dialogue: ${String(layer)},${assTime(start)},${assTime(end)},${style.name},,0,0,0,,${text}`,
    ),
  ].join("\n")}\n`;
