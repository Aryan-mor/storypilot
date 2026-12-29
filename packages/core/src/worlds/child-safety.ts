import type { Subject } from "@packages/db/worlds/worlds";

const UNSAFE_WORDS = [
  "nude",
  "nudity",
  "naked",
  "undress(?:ed|es|ing)?",
  "unclothed",
  "topless",
  "shirtless",
  "bare[ -]?(?:foot|feet|footed|skin|chest|torso|legs?|arms?|shoulders?|midriff|belly|body|back)",
  "without (?:any )?clothes",
  "no clothes",
  "wear(?:s|ing)? nothing",
  "underwear",
  "undies",
  "undergarments?",
  "underpants",
  "panties",
  "briefs",
  "boxer shorts",
  "bras?",
  "lingerie",
  "thong",
  "diapers?",
  "napp(?:y|ies)",
  "swim[ -]?(?:suit|wear)",
  "swim(?:ming)? (?:trunks|costume)",
  "bathing (?:suit|costume)",
  "bikini",
  "sex",
  "sexy",
  "sexual\\w*",
  "sensual\\w*",
  "seduc\\w+",
  "erotic\\w*",
  "provocative",
  "alluring",
  "suggestive",
  "flirt\\w*",
  "romance",
  "romantic\\w*",
  "kiss(?:es|ed|ing)?",
  "glamou?r(?:ous)?",
  "cleavage",
  "breasts?",
  "buttocks",
  "curvy",
  "voluptuous",
  "busty",
  "crop(?:ped)? top",
  "mini[ -]?skirt",
  "fitted",
  "body[ -]?con",
  "skin[ -]?tight",
  "(?:tight|form|figure)[ -]?(?:fitting|hugging)",
  "tight (?:top|shirt|t-shirt|dress|jeans|trousers|pants|shorts|clothes|leggings|outfit)",
];
const UNSAFE = new RegExp(`\\b(?:${UNSAFE_WORDS.join("|")})\\b`, "i");

/**
 * Throws when words about a child name undress, a fitted body or romance. It knows English words
 * only and cannot judge a meaning, so the user still has to look at every picture.
 */
export const checkChildWords = (...texts: readonly string[]): void => {
  const found = UNSAFE.exec(texts.join("\n"))?.[0];
  if (found) {
    throw new Error(`Words about a child cannot say "${found}". Change them`);
  }
};

const CHILD =
  /\b(?:child|children|childlike|kid|girl|boy|toddler|baby|infant|preteen|teen|teenage|teenager|schoolgirl|schoolboy|daughter|son|underage|minor)\b/i;
const AGE = /\b(?:aged? (\d{1,2})|(\d{1,2})[ -]?(?:years?|yrs?)[ -]?old)\b/gi;
const PERSON =
  /\b(?:child|children|kid|girl|boy|toddler|schoolgirl|schoolboy|man|woman|person|human)\b/i;

const namesChild = (text: string): boolean =>
  CHILD.test(text) || [...text.matchAll(AGE)].some(([, aged, old]) => Number(aged ?? old) < 18);

/** Keeps a kind that describes a child or a person from being drawn with other words. */
export const checkSubject = (subject: Subject, ...texts: readonly string[]): void => {
  const words = texts.join("\n");
  if (subject === "child") {
    checkChildWords(words);
  }
  if (subject === "adult" && namesChild(words)) {
    throw new Error('This describes a child. Make it a kind for a child (subject "child")');
  }
  if (subject === "animal" && PERSON.test(words)) {
    throw new Error("A kind for an animal cannot describe a person. Choose an adult or a child");
  }
};
