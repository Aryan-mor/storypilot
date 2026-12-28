import type { Kind } from "@packages/db/worlds/worlds";

/** The words that a kind of character adds in one world. */
export interface KindWords {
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
}

/** The words that a world puts into the prompts. */
export interface World {
  name: string;
  /** The kinds that a character of this world can be. */
  kinds: Partial<Record<Kind, KindWords>>;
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
}
