import type { SequenceItem, SequenceScript } from "../../scripts/sequence-import";
import { COUNT_RULES, EXCLUSIVE_RULES, type CountRule, type ExclusiveRule } from "./conflict-rules";
import type { ImportWarning } from "./import-warning";

type SequenceCharacter = SequenceItem["characters"][number];

const sameName = (first: string, second: string): boolean =>
  first.trim().toLowerCase() === second.trim().toLowerCase();

const names = (text: string, name: string): boolean =>
  text.toLowerCase().includes(name.trim().toLowerCase());

const sentencesOf = (text: string): string[] =>
  text
    .split(/(?<=[.!?])\s+|;\s*/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

/** The outfit that the continuity bible gives this character on the day of the sequence. */
const outfitFragments = (
  { continuityBible }: Pick<SequenceScript, "continuityBible">,
  sequence: SequenceItem,
  { lookName, name }: SequenceCharacter,
): string[] =>
  continuityBible.outfitsByDay
    .filter(
      (outfit) =>
        sameName(outfit.character, name) &&
        outfit.dayId === sequence.storyDay &&
        (lookName === null || sameName(outfit.lookName, lookName)),
    )
    .flatMap(({ clothes, hairAndMakeup }) => [clothes, hairAndMakeup]);

/** Free text counts only where it is about this character alone, so a neighbour's shoes are not theirs. */
const sentencesAbout = (sequence: SequenceItem, { name }: SequenceCharacter): string[] => {
  const others = sequence.characters.filter((other) => !sameName(other.name, name));
  const texts = [
    sequence.startFrame,
    sequence.cameraFraming,
    ...sequence.actionBeats.map((b) => b.action),
  ];
  return texts
    .flatMap(sentencesOf)
    .filter(
      (sentence) => names(sentence, name) && !others.some((other) => names(sentence, other.name)),
    );
};

/** Everything the script says about what one character wears and how they look in one sequence. */
const fragmentsOf = (
  script: Pick<SequenceScript, "continuityBible">,
  sequence: SequenceItem,
  character: SequenceCharacter,
): string[] =>
  [
    character.clothes,
    character.hairAndMakeup,
    ...outfitFragments(script, sequence, character),
    ...sentencesAbout(sequence, character),
  ].filter((fragment) => fragment.trim() !== "");

const matchOf = (text: string, pattern: RegExp): string | undefined =>
  text.match(pattern)?.[0]?.trim();

const exclusiveProblem = (text: string, rule: ExclusiveRule): string | undefined => {
  const first = matchOf(text, rule.first);
  if (first === undefined) {
    return undefined;
  }
  // "No shoes" must not count as shoes, and shoes in a hand are not worn.
  const withoutFirst = text.replaceAll(rule.first, " ");
  const rest = rule.ignore ? withoutFirst.replaceAll(rule.ignore, " ") : withoutFirst;
  const second = matchOf(rest, rule.second);
  return second === undefined ? undefined : `${rule.label} ("${first}" and "${second}")`;
};

const countProblem = (fragments: readonly string[], rule: CountRule): string | undefined => {
  const counts = new Set(
    fragments.flatMap((fragment) =>
      rule.counts
        .filter(({ pattern }) => fragment.search(pattern) !== -1)
        .map(({ count }) => count),
    ),
  );
  return counts.size < 2
    ? undefined
    : `different numbers of ${rule.item} (${[...counts].toSorted((a, b) => a - b).join(" and ")})`;
};

const problemsOf = (fragments: readonly string[]): string[] => {
  const text = fragments.join(". ");
  return [
    ...EXCLUSIVE_RULES.map((rule) => exclusiveProblem(text, rule)),
    ...COUNT_RULES.map((rule) => countProblem(fragments, rule)),
  ].filter((problem) => problem !== undefined);
};

/** Clothes and state of one character that contradict each other inside one sequence. */
export const checkWardrobeConflicts = (
  script: Pick<SequenceScript, "continuityBible">,
  sequences: readonly SequenceItem[],
): ImportWarning[] =>
  sequences.flatMap((sequence) =>
    sequence.characters.flatMap((character) =>
      problemsOf(fragmentsOf(script, sequence, character)).map((problem) => ({
        character: character.name,
        check: "wardrobe-conflict" as const,
        message: `${character.name} in ${sequence.sequenceId}: ${problem}. Make clothes and state agree in one sequence.`,
        sequenceId: sequence.sequenceId,
      })),
    ),
  );
