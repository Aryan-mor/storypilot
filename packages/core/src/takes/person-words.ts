import type { Kind, Subject } from "@packages/db/worlds/worlds";

/** A character as one shot shows them. */
export interface SeenPerson {
  description: string;
  kind: Kind | null;
  /** The clothes of their look. Null in the clothes of their own sheet. */
  outfit: string | null;
  subject: Subject;
}

/** How a video model is told about somebody, because it knows no names. */
export interface PersonWords {
  /** Such as "a man with short dark hair, in a black suit". */
  look: string;
  noun: string;
  possessive: string;
  pronoun: string;
  /** Such as "short dark hair". Empty when nothing is known. */
  traits: string;
}

type Noun = Pick<PersonWords, "noun" | "possessive" | "pronoun">;

const HE = { possessive: "his", pronoun: "he" } as const;
const SHE = { possessive: "her", pronoun: "she" } as const;
const THEY = { possessive: "their", pronoun: "they" } as const;
const ANIMAL: Noun = { noun: "animal", possessive: "its", pronoun: "it" };

const MALE = /\b(?:man|boy|he|his|him)\b/i;
const FEMALE = /\b(?:woman|girl|she|her|hers)\b/i;

/** What is named first, because a description can also name somebody else, such as a husband. */
const isFirst = (text: string, one: RegExp, other: RegExp): boolean => {
  const at = text.search(one);
  const otherAt = text.search(other);
  return at !== -1 && (otherAt === -1 || at < otherAt);
};

const nounOf = ({ description, kind, subject }: SeenPerson): Noun => {
  if (subject === "animal") {
    return ANIMAL;
  }
  const isChild = subject === "child";
  const words = `${kind ?? ""} ${description}`;
  if (isFirst(words, FEMALE, MALE)) {
    return { noun: isChild ? "girl" : "woman", ...SHE };
  }
  if (isFirst(words, MALE, FEMALE)) {
    return { noun: isChild ? "boy" : "man", ...HE };
  }
  return { noun: isChild ? "child" : "person", ...THEY };
};

const HAIR =
  /(?:(?:very )?(?:long|short|thick|thin|voluminous|sleek|loose|straight|curly|wavy), )*[^,;.:\n]*?\bhair\b(?!:)/i;
const WIG = /(?:[\w-]+ ){0,2}\bwig\b/i;
const BEARD = /(?:[\w-]+ ){0,2}\b(?:beard|goatee|moustache|mustache|stubble)\b/i;
const GLASSES = /(?:[\w-]+ ){0,2}\b(?:sun)?glasses\b/i;
const GARMENT =
  /[^,;.:\n]*?\b(?:suit|tuxedo|dress|gown|robe|uniform|tunic|kaftan|coat|overcoat|jacket|blazer|cardigan|hoodie|sweater|jumper|pullover|turtleneck|shirt|blouse|top|vest)\b/i;

const MISSING = /\b(?:no|not|never|without)\b/i;
/** What stands before the words that describe something. */
const LEAD = /^.*\b(?:a|an|the|with|has|have|in|of|his|her|their|its|wears|wearing)\s+/i;
const TAKES_NO_ARTICLE = /(?:hair|stubble|glasses)$/i;

const withArticle = (words: string): string => {
  if (TAKES_NO_ARTICLE.test(words)) {
    return words;
  }
  return `${/^[aeiou]/i.test(words) ? "an" : "a"} ${words}`;
};

const firstLower = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

const find = (text: string, pattern: RegExp): string[] => {
  const found = pattern.exec(text)?.[0].trim();
  if (found === undefined || MISSING.test(found)) {
    return [];
  }
  const words = found.replace(LEAD, "");
  // A single word, such as "hair", says nothing.
  return words.includes(" ") ? [withArticle(firstLower(words))] : [];
};

/** An outfit can be a list with a title in front of each point. */
const plain = (text: string): string =>
  text.replaceAll(/\*\*[^*\n]+:\*\*/g, "").replaceAll(/[*_#]/g, "");

const traitsOf = ({ description }: SeenPerson, outfit: string): string => {
  const [wig] = find(outfit, WIG);
  const hair = wig
    ? [
        wig
          .replace(/^an? /, "")
          .replace(/^realistic /i, "")
          .replace(/wig$/i, "hair"),
      ]
    : find(description, HAIR);
  const [glasses = find(description, GLASSES)[0]] = find(outfit, GLASSES);
  return [...hair, ...find(description, BEARD), ...(glasses ? [glasses] : [])].join(" and ");
};

/** With a child in the picture the clothes stay out, because those of an adult may not fit there. */
export const describePerson = (person: SeenPerson, namesClothes: boolean): PersonWords => {
  const noun = nounOf(person);
  const outfit = plain(person.outfit ?? "");
  const traits = traitsOf(person, outfit);
  const [garment] = namesClothes ? find(outfit, GARMENT) : [];
  const look = `${withArticle(noun.noun)}${traits ? ` with ${traits}` : ""}${garment ? `, in ${garment}` : ""}`;
  return { ...noun, look, traits };
};
