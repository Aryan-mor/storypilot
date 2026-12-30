import {
  assAlpha,
  assColor,
  assDocument,
  MIDDLE_CENTER,
  plainText,
  SIDE_MARGIN,
  wrapText,
  type Style,
  type TextEvent,
} from "./ass";
import { badgeText } from "./card-words";
import { WIDTH } from "./format";
import { textWidth } from "./glyph-width";
import { isVoteCard, type Card, type CardOption, type Language } from "./reel";
import { fitTitle, titleAss } from "./title-fit";

/** The largest a text may be: its size, the letters in a line at that size, and its height. */
interface TextBox {
  maxLetters: number;
  size: number;
  textHeight: number;
}

interface Layout {
  badge: { height: number; offset: number; size: number; width: number };
  option: TextBox & { height: number; offset: number };
  question: TextBox & { y: number };
  step: number;
  top: number;
}

const TWO_OPTIONS: Layout = {
  badge: { height: 112, offset: -108, size: 80, width: 520 },
  option: { height: 330, maxLetters: 15, offset: 56, size: 120, textHeight: 220 },
  question: { maxLetters: 14, size: 150, textHeight: 420, y: 420 },
  step: 380,
  top: 840,
};
const THREE_OPTIONS: Layout = {
  badge: { height: 100, offset: -96, size: 72, width: 500 },
  option: { height: 290, maxLetters: 16, offset: 50, size: 108, textHeight: 190 },
  question: { maxLetters: 14, size: 135, textHeight: 320, y: 320 },
  step: 320,
  top: 620,
};

const STYLE: Style = { alignment: MIDDLE_CENTER, bottomMargin: 0, name: "Card", size: 68 };
const OPTION_COLORS = ["#FF4D6D", "#3DA5FF", "#2ECC71"] as const;
const FADE_IN_MS = 300;
const SIZE_STEP = 4;
const MIN_SIZE = 32;
const PANEL = { alpha: 0x24, border: 6, color: "#120E1A", radius: 42, width: 900 };
/** Follow invite under a continuation title that moves up to balance the card. */
const FOLLOW = { maxSize: 110, minSize: 80, preferOneLine: 100, titleY: 740, y: 1160 };
const SAFE_WIDTH = WIDTH - 2 * SIDE_MARGIN;

const place = (y: number): string =>
  `\\an${String(MIDDLE_CENTER)}\\pos(${String(WIDTH / 2)},${String(y)})\\fad(${String(FADE_IN_MS)},0)`;

/** A rounded rectangle in ASS drawing commands. */
const pill = (width: number, height: number, radius: number): string => {
  const [right, bottom] = [width - radius, height - radius];
  return [
    ["m", radius, 0, "l", right, 0, "b", width, 0, width, 0, width, radius],
    ["l", width, bottom, "b", width, height, width, height, right, height],
    ["l", radius, height, "b", 0, height, 0, height, 0, bottom],
    ["l", 0, radius, "b", 0, 0, 0, 0, radius, 0],
  ]
    .flat()
    .join(" ");
};

/** A long text gets smaller, with more letters in a line, until it fits its box. */
const fitText = (text: string, { maxLetters, size, textHeight }: TextBox): string => {
  const lineBreak = String.raw`\N`;
  let fitted = size;
  let wrapped = wrapText(text, maxLetters);
  while (wrapped.split(lineBreak).length * fitted > textHeight && fitted > MIN_SIZE) {
    fitted -= SIZE_STEP;
    wrapped = wrapText(text, Math.floor((maxLetters * size) / fitted));
  }
  return `{\\fs${String(fitted)}}${wrapped}`;
};

const drawing = (y: number, look: string, shape: string): string =>
  `{${place(y)}\\p1\\shad0${look}}${shape}{\\p0}`;

const optionTexts = (
  { text }: CardOption,
  position: number,
  language: Language,
  { badge, option, step, top }: Layout,
): string[] => {
  const y = top + position * step;
  const color = assColor(OPTION_COLORS[position] ?? OPTION_COLORS[0]);
  const panelLook = `\\bord${String(PANEL.border)}\\1c${assColor(PANEL.color)}\\1a${assAlpha(PANEL.alpha)}\\3c${color}`;
  return [
    drawing(y, panelLook, pill(PANEL.width, option.height, PANEL.radius)),
    drawing(
      y + badge.offset,
      `\\bord0\\1c${color}`,
      pill(badge.width, badge.height, badge.height / 2),
    ),
    `{${place(y + badge.offset)}\\fs${String(badge.size)}\\bord3\\shad0}${badgeText(position, language)}`,
    `{${place(y + option.offset)}}${fitText(text, option)}`,
  ];
};

const followSize = (text: string): number => {
  let size = FOLLOW.maxSize;
  while (size > FOLLOW.minSize && textWidth(text, size) > SAFE_WIDTH) {
    size -= 2;
  }
  return size;
};

const followLines = (text: string): string[] => {
  const words = text.split(/\s+/).filter((word) => word !== "");
  if (words.length < 2) {
    return [text];
  }
  let best = 1;
  let bestGap = Number.POSITIVE_INFINITY;
  for (let at = 1; at < words.length; at += 1) {
    const gap = Math.abs(
      textWidth(words.slice(0, at).join(" "), FOLLOW.maxSize) -
        textWidth(words.slice(at).join(" "), FOLLOW.maxSize),
    );
    if (gap < bestGap) {
      best = at;
      bestGap = gap;
    }
  }
  return [words.slice(0, best).join(" "), words.slice(best).join(" ")];
};

const followAss = (text: string): string => {
  const plain = plainText(text);
  const one = followSize(plain);
  if (textWidth(plain, one) <= SAFE_WIDTH && one >= FOLLOW.preferOneLine) {
    return `{\\fs${String(one)}\\bord6\\shad3}${plain}`;
  }
  const lines = followLines(plain);
  const longest = lines.reduce((widest, line) =>
    textWidth(line, FOLLOW.maxSize) > textWidth(widest, FOLLOW.maxSize) ? line : widest,
  );
  const size = followSize(longest);
  return `{\\fs${String(size)}\\bord6\\shad3}${lines.join(String.raw`\N`)}`;
};
/** The vote card, or a title with no vote boxes. */
export const cardDocument = (
  card: Card,
  language: Language,
  window: Pick<TextEvent, "end" | "start">,
): string => {
  if (!isVoteCard(card)) {
    const follow = card.follow?.trim() ?? "";
    const texts = [
      `{${place(follow === "" ? 960 : FOLLOW.titleY)}}${titleAss(fitTitle(card.title))}`,
      ...(follow === "" ? [] : [`{${place(FOLLOW.y)}}${followAss(follow)}`]),
    ];
    return assDocument(
      STYLE,
      texts.map((text) => ({ ...window, text })),
    );
  }
  const { options, question } = card;
  const layout = options.length > 2 ? THREE_OPTIONS : TWO_OPTIONS;
  const texts = [
    `{${place(layout.question.y)}}${fitText(question, layout.question)}`,
    ...options.flatMap((option, position) => optionTexts(option, position, language, layout)),
  ];
  return assDocument(
    STYLE,
    texts.map((text) => ({ ...window, text })),
  );
};
