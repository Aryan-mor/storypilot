import type { SequenceItem } from "../../scripts/sequence-import";
import type { ImportWarning } from "./import-warning";

const WIDE_FRAMING = /\b(?:wide|establishing|long shot|full shot|master shot)\b/i;

const isNarrator = (speaker: string): boolean => speaker.trim().toLowerCase() === "narrator";

const speakersSeenIn = ({ lines }: SequenceItem): string[] => [
  ...new Set(
    lines
      .filter(({ onScreen, speaker }) => onScreen && !isNarrator(speaker))
      .map(({ speaker }) => speaker.trim()),
  ),
];

const warning = ({ sequenceId }: SequenceItem, message: string): ImportWarning => ({
  check: "dialogue-coverage",
  message,
  sequenceId,
});

const opensNewPlace = (sequence: SequenceItem, previous: SequenceItem): boolean =>
  sequence.location !== previous.location || sequence.storyDay !== previous.storyDay;

const checkSpeakers = (sequence: SequenceItem): ImportWarning[] => {
  const speakers = speakersSeenIn(sequence);
  if (speakers.length < 2) {
    return [];
  }
  return [
    warning(
      sequence,
      `${speakers.join(" and ")} both speak in this sequence. Cut on every speaker change: one sequence for each speaker turn, framed as a close-up or over the shoulder of the listener.`,
    ),
  ];
};

const checkEstablishing = (sequence: SequenceItem, previous: SequenceItem): ImportWarning[] => {
  const framing = sequence.cameraFraming.trim();
  if (!opensNewPlace(sequence, previous) || framing === "" || WIDE_FRAMING.test(framing)) {
    return [];
  }
  return [
    warning(
      sequence,
      `A new place or time (${sequence.location}) opens on "${framing}". Open it with a wide establishing shot.`,
    ),
  ];
};

/**
 * Where two characters speak in one sequence, and where a new place or time does not open on a
 * wide shot. The first sequence is a cold open and may start close.
 */
export const checkDialogueCoverage = (sequences: readonly SequenceItem[]): ImportWarning[] =>
  sequences.flatMap((sequence, index) => {
    const previous = sequences[index - 1];
    return [...checkSpeakers(sequence), ...(previous ? checkEstablishing(sequence, previous) : [])];
  });
