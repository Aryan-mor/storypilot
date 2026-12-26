import {
  assAlpha,
  assColor,
  assDocument,
  MIDDLE_CENTER,
  wrapText,
  type Style,
  type TextEvent,
} from "./ass";
import { badgeText } from "./card-words";
import { WIDTH } from "./format";
import type { Action, Card, CardOption, Language } from "./reel";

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
  badge: { height: 100, offset: -96, size: 68, width: 460 },
  option: { height: 310, maxLetters: 26, offset: 52, size: 68, textHeight: 200 },
  question: { maxLetters: 22, size: 96, textHeight: 400, y: 440 },
  step: 360,
  top: 820,
};
const THREE_OPTIONS: Layout = {
  badge: { height: 88, offset: -84, size: 60, width: 430 },
  option: { height: 270, maxLetters: 28, offset: 46, size: 60, textHeight: 170 },
  question: { maxLetters: 22, size: 88, textHeight: 300, y: 340 },
  step: 305,
  top: 640,
};

const STYLE: Style = { alignment: MIDDLE_CENTER, bottomMargin: 0, name: "Card", size: 68 };
const ACTION_COLORS: Record<Action, string> = {
  comment: "#3DA5FF",
  like: "#FF4D6D",
  share: "#2ECC71",
};
const FADE_IN_MS = 300;
const SIZE_STEP = 4;
const MIN_SIZE = 32;
const PANEL = { alpha: 0x24, border: 6, color: "#120E1A", radius: 42, width: 900 };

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
  { action, text }: CardOption,
  position: number,
  language: Language,
  { badge, option, step, top }: Layout,
): string[] => {
  const y = top + position * step;
  const color = assColor(ACTION_COLORS[action]);
  const panelLook = `\\bord${String(PANEL.border)}\\1c${assColor(PANEL.color)}\\1a${assAlpha(PANEL.alpha)}\\3c${color}`;
  return [
    drawing(y, panelLook, pill(PANEL.width, option.height, PANEL.radius)),
    drawing(
      y + badge.offset,
      `\\bord0\\1c${color}`,
      pill(badge.width, badge.height, badge.height / 2),
    ),
    `{${place(y + badge.offset)}\\fs${String(badge.size)}\\bord3\\shad0}${badgeText(action, position, language)}`,
    `{${place(y + option.offset)}}${fitText(text, option)}`,
  ];
};

/** The vote card: the question, then each option on a panel under what to do for it. */
export const cardDocument = (
  { options, question }: Card,
  language: Language,
  window: Pick<TextEvent, "end" | "start">,
): string => {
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
