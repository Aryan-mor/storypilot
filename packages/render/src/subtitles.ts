import {
  assColor,
  assDocument,
  BOTTOM_CENTER,
  MIDDLE_CENTER,
  plainText,
  TOP_CENTER,
  wrapText,
  type Style,
  type TextEvent,
} from "./ass";
import type { Cue } from "./cues";
import { WIDTH } from "./format";
import type { SubtitleStyle } from "./reel";

/** The bottom margin keeps the text above the caption and buttons that Instagram draws. */
const STYLE: Style = { alignment: BOTTOM_CENTER, bottomMargin: 600, name: "Subtitle", size: 92 };
const FADE_MS = 60;

const HOOK = { color: "#FFD84A", fadeMs: 150, maxLetters: 22, size: 84, top: 300 };
const FLASHBACK = { color: "#FFF3D1", fadeMs: 180, maxLetters: 24, size: 60, top: 210 };
/** Below the faces, and above the caption and buttons at the bottom of Instagram Reels. */
const BAND = {
  background: "#FFFFFF",
  bottomY: 1700,
  fadeMs: 40,
  maxLetters: 26,
  paddingY: 20,
  size: 64,
  textColor: "#111111",
};

export interface SubtitleOptions {
  /** Top captions shown during flashback shots (e.g. "یک سال قبل"). */
  flashbacks?: readonly Cue[] | undefined;
  style?: SubtitleStyle | undefined;
}

const fade = (ms: number): string => `\\fad(${String(ms)},${String(ms)})`;

const outlineEvent = ({ end, start, text }: Cue): TextEvent => ({
  end,
  layer: 1,
  start,
  text: `{${fade(FADE_MS)}}${plainText(text)}`,
});

const bandEvents = ({ end, start, text }: Cue): TextEvent[] => {
  const wrapped = wrapText(text, BAND.maxLetters);
  const lineCount = wrapped.split(String.raw`\N`).length;
  const bandHeight = lineCount * Math.round(BAND.size * 1.35) + BAND.paddingY * 2;
  const topY = BAND.bottomY - bandHeight;
  const centerY = Math.round(topY + bandHeight / 2);
  const rect = `m 0 0 l ${String(WIDTH)} 0 l ${String(WIDTH)} ${String(bandHeight)} l 0 ${String(bandHeight)}`;
  const boxStyle = `\\an7\\pos(0,${String(topY)})\\1c${assColor(BAND.background)}\\bord0\\shad0${fade(BAND.fadeMs)}\\p1`;
  const textStyle = `\\an${String(MIDDLE_CENTER)}\\pos(${String(WIDTH / 2)},${String(centerY)})\\fs${String(BAND.size)}\\1c${assColor(BAND.textColor)}\\bord0\\shad0${fade(BAND.fadeMs)}`;
  return [
    { end, layer: 0, start, text: `{${boxStyle}}${rect}{\\p0}` },
    { end, layer: 1, start, text: `{${textStyle}}${wrapped}` },
  ];
};

const hookEvent = ({ end, start, text }: Cue): TextEvent => {
  const place = `\\an${String(TOP_CENTER)}\\pos(${String(WIDTH / 2)},${String(HOOK.top)})`;
  const look = `\\fs${String(HOOK.size)}\\c${assColor(HOOK.color)}${fade(HOOK.fadeMs)}`;
  return { end, layer: 2, start, text: `{${place}${look}}${wrapText(text, HOOK.maxLetters)}` };
};

const flashbackEvent = ({ end, start, text }: Cue): TextEvent => {
  const place = `\\an${String(TOP_CENTER)}\\pos(${String(WIDTH / 2)},${String(FLASHBACK.top)})`;
  const look = `\\fs${String(FLASHBACK.size)}\\c${assColor(FLASHBACK.color)}\\bord5\\shad2${fade(FLASHBACK.fadeMs)}`;
  return { end, layer: 2, start, text: `{${place}${look}}${wrapText(text, FLASHBACK.maxLetters)}` };
};

export const subtitlesDocument = (
  cues: readonly Cue[],
  hook?: Cue,
  options: SubtitleOptions = {},
): string => {
  const style = options.style ?? "outline";
  const subtitleEvents = style === "band" ? cues.flatMap(bandEvents) : cues.map(outlineEvent);
  const flashbackEvents = (options.flashbacks ?? []).map(flashbackEvent);
  return assDocument(STYLE, [
    ...subtitleEvents,
    ...(hook ? [hookEvent(hook)] : []),
    ...flashbackEvents,
  ]);
};
