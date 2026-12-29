import { OUTLINE, plainText, SHADOW, SIDE_MARGIN, STYLE_SIZE } from "./ass";
import { WIDTH } from "./format";
import { textWidth } from "./glyph-width";

/** How a title is drawn so it fills the frame without leaving the safe width. */
export interface FittedTitle {
  lines: readonly string[];
  outline: number;
  shadow: number;
  size: number;
}

const SAFE_WIDTH = WIDTH - 2 * SIDE_MARGIN;
const MIN_SPAN = WIDTH * 0.6;
const PREFER_SPAN = WIDTH * 0.8;
const MAX_BLOCK = 700;
const MIN_SIZE = 32;
const LINE_BREAK = String.raw`\N`;

const outlineOf = (size: number): number => Math.max(1, Math.round((OUTLINE * size) / STYLE_SIZE));
const shadowOf = (size: number): number => Math.max(0, Math.round((SHADOW * size) / STYLE_SIZE));

const occupied = (text: string, size: number): number =>
  textWidth(text, size) + 2 * outlineOf(size) + shadowOf(size);

const longest = (lines: readonly string[], size: number): number =>
  Math.max(...lines.map((line) => occupied(line, size)));

const fits = (lines: readonly string[], size: number): boolean =>
  size * lines.length <= MAX_BLOCK && longest(lines, size) <= SAFE_WIDTH;

/** The largest size that still keeps every line inside the safe width and the block height. */
const largestSize = (lines: readonly string[]): number => {
  let low = MIN_SIZE;
  let high = Math.max(MIN_SIZE, Math.floor(MAX_BLOCK / lines.length));
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (fits(lines, mid)) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return low;
};

const sizeForSpan = (text: string, span: number): number => {
  let low = MIN_SIZE;
  let high = MAX_BLOCK;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (textWidth(text, mid) <= span) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return low;
};

const balancedLines = (text: string): string[] => {
  const words = text.split(" ");
  if (words.length < 2) {
    return [text];
  }
  let best = [text];
  let bestGap = Number.POSITIVE_INFINITY;
  for (let split = 1; split < words.length; split += 1) {
    const lines = [words.slice(0, split).join(" "), words.slice(split).join(" ")];
    const gap = Math.abs(textWidth(lines[0] ?? "", 100) - textWidth(lines[1] ?? "", 100));
    if (gap < bestGap) {
      best = lines;
      bestGap = gap;
    }
  }
  return best;
};

const fittedSize = (lines: readonly string[]): number => {
  const limit = largestSize(lines);
  const longestLine = lines.reduce((widest, line) =>
    textWidth(line, 100) > textWidth(widest, 100) ? line : widest,
  );
  const preferred = Math.min(limit, sizeForSpan(longestLine, PREFER_SPAN));
  return textWidth(longestLine, preferred) >= MIN_SPAN ? preferred : limit;
};

/** Chooses one or two lines and a size that fills the frame. */
export const fitTitle = (title: string): FittedTitle => {
  const text = plainText(title);
  const one = [text];
  const two = balancedLines(text);
  const oneSize = fittedSize(one);
  const twoSize = two.length > 1 ? fittedSize(two) : 0;
  const twoSpan = Math.max(...two.map((line) => textWidth(line, twoSize)));
  const useTwo = twoSize > oneSize && twoSpan >= MIN_SPAN;
  const lines = useTwo ? two : one;
  const size = useTwo ? twoSize : oneSize;
  return { lines, outline: outlineOf(size), shadow: shadowOf(size), size };
};

export const titleAss = ({ lines, outline, shadow, size }: FittedTitle): string =>
  `{\\fs${String(size)}\\bord${String(outline)}\\shad${String(shadow)}}${lines.join(LINE_BREAK)}`;
