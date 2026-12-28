import type { Kind } from "@packages/db/worlds/worlds";

/** The words that a world puts into the prompts. */
export interface World {
  /** Says in words what the outfit picture of each kind shows. */
  clothes: Record<Kind, string>;
  /** What a script calls the pictures that it describes. */
  pictureWord: string;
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
    /** How places and shots look. */
    style: readonly string[];
  };
}
