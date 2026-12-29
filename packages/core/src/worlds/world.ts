import type { Subject } from "@packages/db/worlds/worlds";

/** The words that a kind of character adds in one world. */
export interface KindWords {
  name: string;
  /** Says in words what the outfit picture shows. */
  clothes: string;
  /** What the description of a new character starts with. */
  firstDescription: string;
  /** Keeps the body what it is, on every sheet. */
  body?: string;
  /** For the identity sheet only, because an outfit may cover it. */
  bareBody?: string;
  /** Tells the script writer what this character is, when a name does not show it. */
  inScript?: string;
  /** A child and an animal are drawn with other words than an adult. */
  subject: Subject;
}

/** The words that a world puts into the prompts. */
export interface World {
  name: string;
  /** The kinds that a character of this world can be. */
  kinds: Partial<Record<string, KindWords>>;
  /** What a script calls the pictures that it describes. */
  pictureWord: string;
  /** How places look. */
  place: readonly string[];
  sheet: {
    /** Asks to show the character as the description says. */
    identityDetails: string;
    identityTitle: (name: string) => string;
    /** Puts the outfit of image 1 on the character. */
    lockedOutfit: (clothes: string) => string;
    /** The layout, background and look of every sheet. */
    lines: readonly string[];
    outfitTitle: (name: string) => string;
    /** Keeps the person of the identity sheet on an outfit sheet. */
    sameCharacter: string;
  };
  shot: {
    sameCharacters: string;
    style: readonly string[];
  };
  /** The words for a sheet or a shot that shows a child or an animal. */
  variants: Record<Exclude<Subject, "adult">, Pick<World, "sheet" | "shot">>;
}
