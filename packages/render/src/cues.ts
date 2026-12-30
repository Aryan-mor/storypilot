import type { Clip } from "./clip";
import { SAMPLE_RATE } from "./format";
import { countLetters, matchSpeech } from "./match-speech";
import type { Span } from "./speech";

/** Text on screen for a while, in seconds. */
export interface Cue {
  end: number;
  start: number;
  text: string;
}

export type CueMode = "chunks" | "sentences";

export interface LineCuesOptions {
  mode?: CueMode | undefined;
}

const MAX_WORDS = 4;
const MAX_SENTENCE_WORDS = 12;
/** The last words of a line stay this long after the voice stops. */
const LINGER = 0.4;

export const splitSentences = (line: string): string[] => line.trim().split(/(?<=[.!?؟…])\s+/u);

/** Even groups of up to `maxWords` words. Splits at spaces only, so a zero-width joiner keeps a word whole. */
export const chunkWords = (sentence: string, maxWords = MAX_WORDS): string[] => {
  const words = sentence.trim().split(/\s+/u);
  const count = Math.ceil(words.length / maxWords);
  return Array.from({ length: count }, (_, index) =>
    words
      .slice(
        Math.ceil((index * words.length) / count),
        Math.ceil(((index + 1) * words.length) / count),
      )
      .join(" "),
  );
};

/** Shows the chunks of one sentence while it is spoken, each for its share of the letters. */
const sentenceCues = (sentence: string, spans: readonly Span[], mode: CueMode): Cue[] => {
  const chunks =
    mode === "sentences" ? chunkWords(sentence, MAX_SENTENCE_WORDS) : chunkWords(sentence);
  const start = spans[0]?.start ?? 0;
  const length = (spans.at(-1)?.end ?? start) - start;
  const letters = countLetters(sentence) || 1;
  let shown = 0;
  return chunks.map((text) => {
    const from = start + (length * shown) / letters;
    shown += countLetters(text);
    return { end: start + (length * shown) / letters, start: from, text };
  });
};

/** The subtitles of a line that starts at `start`. Nothing stays on screen after `until`. */
export const lineCues = (
  { spans, text }: Clip,
  start: number,
  until: number,
  options: LineCuesOptions = {},
): Cue[] => {
  const mode = options.mode ?? "chunks";
  const sentences = splitSentences(text);
  const matched = matchSpeech(spans, sentences);
  const cues = matched
    ? sentences.flatMap((sentence, index) => sentenceCues(sentence, matched[index] ?? [], mode))
    : sentenceCues(text, spans, mode);
  const inVideo = (samples: number): number => start + samples / SAMPLE_RATE;
  return cues.map((cue, index) => {
    const next = cues[index + 1];
    const end = next ? inVideo(next.start) : Math.min(inVideo(cue.end) + LINGER, until);
    return { end, start: inVideo(cue.start), text: cue.text };
  });
};
