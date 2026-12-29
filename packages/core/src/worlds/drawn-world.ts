import { CHILDREN, PEOPLE, SHEET_VIEWS } from "./shared-words";
import { subjectWords, type SubjectLooks } from "./subject-words";
import type { World } from "./world";

const AVOID = "Not a photograph and not a 3D render: no skin pores, no CGI gloss, no film grain.";
const FRAME = "Vertical portrait 9:16 frame.";

/** The man and the woman of a drawn world, whose bodies have to stay adult. */
export const DRAWN_PEOPLE = {
  woman: {
    ...PEOPLE.woman,
    body: "An adult woman with an adult face and natural adult body proportions.",
  },
  man: {
    ...PEOPLE.man,
    body: "An adult man with an adult face and natural adult body proportions.",
  },
  ...CHILDREN,
} as const;

/** The parts of a drawn style. */
export interface DrawnLook {
  background: string;
  face: string;
  style: string;
}

/** The style lines of a drawn world for a child and for an animal, which has no human face. */
export const drawnSubjects = (
  { background, face, style }: DrawnLook,
  avoid: string,
): SubjectLooks => ({
  avoid,
  sheet: { animal: style, child: `${style} ${face}` },
  shot: {
    animal: [style, background, FRAME, avoid],
    child: [style, face, background, FRAME, avoid],
  },
});

interface Drawing {
  /** What the drawing is not. */
  avoid?: string;
  /** The look of a child or an animal, where the look of the adults does not fit them. */
  others?: DrawnLook;
  /** How the backgrounds are drawn. */
  background: string;
  /** How faces are drawn. */
  face: string;
  kinds: World["kinds"];
  name: string;
  pictureWord: string;
  /** The art style. */
  style: string;
}

export const drawnWorld = ({
  avoid = AVOID,
  background,
  face,
  kinds,
  name,
  others,
  pictureWord,
  style,
}: Drawing): World => ({
  name,
  kinds,
  pictureWord,
  place: [style, background, FRAME, avoid],
  sheet: {
    identityDetails:
      "Show the character's age, build, skin tone, hair, eyes and facial features exactly as described, with every tattoo or scar at its exact body location.",
    identityTitle: () =>
      `Character model sheet of one adult character: the identity base sheet. ${style} ${face}`,
    lockedOutfit: (clothes) =>
      `Outfit (locked): dress the character in exactly the outfit of image 1, ${clothes}, with the same cut and color, in place of any clothes that the description names. Use image 1 for clothing only, never its background or layout.`,
    lines: [
      "Layout: one single cohesive 60/40 master reference sheet of the same character: full-body views plus headshots.",
      ...SHEET_VIEWS,
      "Plain light-gray seamless background with soft even lighting; no scenery, no other people, no props, no text, no labels, no watermark.",
      avoid,
    ],
    outfitTitle: () =>
      `Character model sheet of one adult character in another outfit. ${style} ${face}`,
    sameCharacter:
      "Image 1 is the identity reference. Draw this exact same character: same face, body build, skin tone, hair, tattoos and distinctive marks. Do not alter facial features or proportions.",
  },
  shot: {
    sameCharacters:
      "Each character is the same character as in their attached reference sheet: keep face, hairstyle, skin tone, build and wardrobe identical; draw them in the scene, never change their design.",
    style: [style, face, background, FRAME, avoid],
  },
  variants: subjectWords(drawnSubjects(others ?? { background, face, style }, avoid)),
});
