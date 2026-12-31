import type { SequenceItem } from "../../scripts/sequence-import";

export interface SpokenLine {
  endSec: number;
  isNarrator: boolean;
  sequenceId: string;
  startSec: number;
}

export interface Timeline {
  lines: readonly SpokenLine[];
  /** Where each sequence starts and ends in the episode, in order. */
  sequences: readonly { endSec: number; sequenceId: string; startSec: number }[];
  totalSec: number;
}

const isNarrator = (speaker: string): boolean => speaker.trim().toLowerCase() === "narrator";

/** Puts the times of the lines, which count from the start of their sequence, on one clock. */
export const buildTimeline = (sequences: readonly SequenceItem[]): Timeline => {
  let offset = 0;
  const placed = sequences.map((sequence) => {
    const startSec = offset;
    offset += sequence.durationSec;
    return { endSec: offset, sequence, startSec };
  });
  const lines = placed
    .flatMap(({ sequence, startSec }) =>
      sequence.lines.map((line) => ({
        endSec: startSec + line.endSec,
        isNarrator: isNarrator(line.speaker),
        sequenceId: sequence.sequenceId,
        startSec: startSec + line.startSec,
      })),
    )
    .toSorted((first, second) => first.startSec - second.startSec);
  return {
    lines,
    sequences: placed.map(({ endSec, sequence, startSec }) => ({
      endSec,
      sequenceId: sequence.sequenceId,
      startSec,
    })),
    totalSec: offset,
  };
};

/** The sequence that is on at a time. The last one holds the end. */
export const sequenceAt = ({ sequences }: Timeline, seconds: number): string =>
  (sequences.find(({ endSec }) => seconds < endSec) ?? sequences.at(-1))?.sequenceId ?? "";
