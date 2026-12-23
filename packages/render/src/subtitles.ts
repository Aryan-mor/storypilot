import {
  assColor,
  assDocument,
  BOTTOM_CENTER,
  plainText,
  TOP_CENTER,
  wrapText,
  type Style,
  type TextEvent,
} from "./ass";
import type { Cue } from "./cues";
import { WIDTH } from "./format";

/** The bottom margin keeps the text above the caption and buttons that Instagram draws. */
const STYLE: Style = { alignment: BOTTOM_CENTER, bottomMargin: 600, name: "Subtitle", size: 92 };
const FADE_MS = 60;

const HOOK = { color: "#FFD84A", fadeMs: 150, maxLetters: 22, size: 84, top: 300 };

const fade = (ms: number): string => `\\fad(${String(ms)},${String(ms)})`;

const subtitleEvent = ({ end, start, text }: Cue): TextEvent => ({
  end,
  start,
  text: `{${fade(FADE_MS)}}${plainText(text)}`,
});

const hookEvent = ({ end, start, text }: Cue): TextEvent => {
  const place = `\\an${String(TOP_CENTER)}\\pos(${String(WIDTH / 2)},${String(HOOK.top)})`;
  const look = `\\fs${String(HOOK.size)}\\c${assColor(HOOK.color)}${fade(HOOK.fadeMs)}`;
  return { end, start, text: `{${place}${look}}${wrapText(text, HOOK.maxLetters)}` };
};

export const subtitlesDocument = (cues: readonly Cue[], hook?: Cue): string =>
  assDocument(STYLE, [...cues.map(subtitleEvent), ...(hook ? [hookEvent(hook)] : [])]);
