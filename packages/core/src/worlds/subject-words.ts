import { SHEET_VIEWS } from "./shared-words";
import type { World } from "./world";

const EVERYONE_DRESSED =
  "Every person in this picture is fully dressed in ordinary everyday clothes, also where a reference sheet shows less.";
const CHILD_CARE =
  "Every child is a young child with natural child proportions, fully dressed in everyday children's clothes, in a calm, ordinary pose.";

const BACKDROP =
  "Plain light-gray seamless background with soft even lighting; no scenery, no other people, no props, no text, no labels, no watermark.";

export interface SubjectLooks {
  /** What the pictures are not. */
  avoid: string;
  /** The art style of a sheet. */
  sheet: Record<"animal" | "child", string>;
  /** The style lines of a shot. */
  shot: Record<"animal" | "child", readonly string[]>;
}

const childWords = ({ avoid, sheet, shot }: SubjectLooks): World["variants"]["child"] => ({
  sheet: {
    identityDetails:
      "Show the child's age, height, skin tone, hair, eyes and face exactly as described, with every freckle or mark where it is.",
    identityTitle: (name) =>
      `Character reference sheet of ${name}, one child: the identity base sheet. ${sheet.child}`,
    lockedOutfit: (clothes) =>
      `Outfit (locked): the child wears exactly ${clothes}, the same in every view, in place of any clothes that the description names.`,
    lines: [
      "Layout: one single cohesive 60/40 reference sheet of the same child: full-length views plus head portraits.",
      SHEET_VIEWS[0],
      SHEET_VIEWS[1],
      "Keep the face, hairstyle, colours, height and clothes identical in every view.",
      CHILD_CARE,
      BACKDROP,
      avoid,
    ],
    outfitTitle: (name) =>
      `Character reference sheet of ${name}, the same child in another outfit. ${sheet.child}`,
    sameCharacter:
      "Image 1 is the identity reference. Show this exact same child: same face, height, skin tone and hair.",
  },
  shot: {
    sameCharacters: `Each character is the same as in their attached reference: keep face, hairstyle, skin tone, size and clothes identical. ${EVERYONE_DRESSED} ${CHILD_CARE}`,
    style: shot.child,
  },
});

const animalWords = ({ avoid, sheet, shot }: SubjectLooks): World["variants"]["animal"] => ({
  sheet: {
    identityDetails:
      "Show the animal's species, age, size, coat, colours, eyes and markings exactly as described.",
    identityTitle: (name) =>
      `Character reference sheet of ${name}, one animal: the identity base sheet. ${sheet.animal}`,
    lockedOutfit: (clothes) =>
      clothes
        ? `It always wears exactly this and nothing else: ${clothes}.`
        : "It wears no clothes.",
    lines: [
      "Layout: one single cohesive 60/40 reference sheet of the same animal: whole views plus head portraits.",
      "Left ~60%: four views of the whole animal at identical scale on one baseline: front view, three-quarter view, side view and back view.",
      "Right ~40%: close-up portraits of the head: a large front one and a three-quarter one.",
      "Keep the shape, size, coat, colours and markings identical in every view.",
      BACKDROP,
      avoid,
    ],
    outfitTitle: (name) =>
      `Character reference sheet of ${name}, the same animal in another outfit. ${sheet.animal}`,
    sameCharacter:
      "Image 1 is the identity reference. Show this exact same animal: same shape, size, coat, colours and markings.",
  },
  shot: {
    sameCharacters:
      "Each character is the same as in their attached reference: keep face, hair or coat, colours, size and any clothes identical.",
    style: shot.animal,
  },
});

/** The words for a child and for an animal in one world. */
export const subjectWords = (looks: SubjectLooks): World["variants"] => ({
  animal: animalWords(looks),
  child: childWords(looks),
});
