/**
 * Two things that cannot both be true of one person in one sequence. To add a rule, add an entry:
 * `first` and `second` are the two sides, and `ignore` names what looks like `second` but is not,
 * such as shoes in a hand.
 */
export interface ExclusiveRule {
  first: RegExp;
  id: string;
  ignore?: RegExp;
  label: string;
  second: RegExp;
}

/** A thing that a person has a number of, such as earrings. Two different numbers contradict. */
export interface CountRule {
  counts: readonly { count: number; pattern: RegExp }[];
  id: string;
  item: string;
}

const WORDS = String.raw`(?:[\w-]+\s+){0,2}`;
const HER = String.raw`(?:her|his|their)`;

export const EXCLUSIVE_RULES: readonly ExclusiveRule[] = [
  {
    first: /\b(?:barefoot|bare[ -]?feet|shoeless|no shoes|without shoes)\b/gi,
    id: "barefoot-and-shoes",
    ignore: new RegExp(
      String.raw`\b(?:carr(?:y|ies|ying)|holds?|holding|held|dangl\w+)\s+\S+\s+(?:shoes?|heels?|sneakers?|boots?|sandals?)\b|\b(?:shoes?|heels?|sneakers?|boots?|sandals?)\s+in\s+${HER}\s+hands?\b`,
      "gi",
    ),
    label: "barefoot and wearing shoes",
    second:
      /\b(?:shoes?|high heels?|heels|sneakers?|boots?|sandals?|loafers?|stilettos?|pumps|flats|slippers?|trainers?)\b/gi,
  },
  {
    first: new RegExp(
      String.raw`\b(?:wears?|wearing|wore)\s+${WORDS}sunglasses\b|\bsunglasses\s+(?:on|over)\s+(?:${HER}|the)\s+(?:face|eyes|nose)\b|\bsunglasses\s+on\b(?!\s+(?:an?|the|${HER})\b)`,
      "gi",
    ),
    id: "sunglasses-on-and-off-face",
    label: "sunglasses on the face and also hooked, on a chain, on the head or in the hand",
    second: new RegExp(
      String.raw`\bsunglasses\s+(?:[\w-]+\s+){0,3}(?:hook(?:ed)?|chain|dangl\w+|hang\w*|tucked|pushed\s+up|off|in\s+${HER}\s+hands?|on\s+(?:${HER}|an?|the)\s+(?:collar|neckline|head|hair|chain|shirt|neck))\b`,
      "gi",
    ),
  },
];

export const COUNT_RULES: readonly CountRule[] = [
  {
    counts: [
      { count: 0, pattern: /\b(?:no|without)\s+earrings?\b/gi },
      {
        count: 1,
        pattern: new RegExp(String.raw`\b(?:one|a\s+single|single|an?)\s+${WORDS}earring\b`, "gi"),
      },
      {
        count: 2,
        pattern: new RegExp(
          String.raw`\b(?:two|a\s+pair\s+of|pair\s+of|both|matching)\s+${WORDS}earrings\b`,
          "gi",
        ),
      },
      {
        count: 3,
        pattern: new RegExp(String.raw`\bthree\s+${WORDS}earrings\b`, "gi"),
      },
    ],
    id: "earring-count",
    item: "earrings",
  },
];
