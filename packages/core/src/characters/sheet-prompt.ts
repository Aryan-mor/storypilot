import type { Gender } from "@packages/db/characters/genders";
import type { Character } from "@packages/db/characters/table";
import { oneLine } from "../pictures/one-line";

/** Says in words what the clothing picture of each gender shows. */
const PICTURED_CLOTHES: Record<Gender, string> = {
  man: "only short charcoal athletic shorts, with a bare torso",
  woman: "a charcoal sports bra and short athletic shorts, nothing over them",
};

const PLAIN_CLOTHES = "a plain white T-shirt, dark blue jeans and white sneakers";

type Dressed = Pick<Character, "description"> & { gender?: Gender | null };

/**
 * How a character looks and what they wear on their own sheet. With a gender the clothing picture
 * decides, so the clothes that the description names are left out.
 */
export const dressOf = ({ description, gender = null }: Dressed) =>
  gender
    ? {
        appearance: description.replace(/^Wears:[^\n]*/gm, "").trim(),
        clothes: PICTURED_CLOTHES[gender],
      }
    : {
        appearance: description,
        clothes: `the clothes that the appearance names, or else ${PLAIN_CLOTHES}`,
      };

const clothingLine = (gender: Gender | null): string =>
  gender
    ? `Outfit (locked): dress the character in exactly the outfit of image 1, ${PICTURED_CLOTHES[gender]}, with the same cut, color and fabric, in place of any clothes that the description names. Use image 1 for clothing only, never its background or layout.`
    : `Clothing: exactly the clothes that the character description names. When it names none: ${PLAIN_CLOTHES}.`;

const identityLines = (gender: Gender | null): string[] => [
  "Show the adult character's age, build, skin tone, hair, eyes and facial features exactly as described, with every tattoo or scar at its exact body location.",
  `${clothingLine(gender)} Relaxed neutral A-pose.`,
];

const SAME_PERSON_LINE =
  "Image 1 is the identity reference. Photograph this exact same real person: same face, body build, skin tone, hair, tattoos and distinctive marks. Do not alter facial features or proportions.";

const SHEET_LINES = [
  "Layout: one single cohesive 60/40 master reference sheet of the same real person, photographed as a film casting and wardrobe turnaround photo sheet: full-body views plus headshots of one actor.",
  "Left ~60%: four full-body standing views from head to toe at identical scale with feet aligned on one baseline: front view, three-quarter view, side profile view, and back view.",
  "Right ~40%: the top two-thirds is one large, razor-sharp front head-and-shoulders portrait with a neutral expression; the bottom third holds two medium head shots: a three-quarter view and a gentle smile.",
  "Keep the face, hairstyle, hair color, eye color, skin tone, body build, height, tattoos and marks identical in every view.",
  "Clean neutral light-gray seamless studio backdrop with soft natural studio lighting, sharp focus, shot on 35mm; no scenery, no other people, no props, no text, no labels, no watermark.",
  "Photorealistic 35mm film casting and wardrobe photography of one real person, not a drawing: natural skin texture with visible pores, natural human proportions, true-to-life color.",
  "Zero anime, manga, cartoon, illustration, cel-shading, painterly or 3D-render cues; no CGI gloss and no plastic or airbrushed AI hyperrealism.",
];

type SheetSubject = Dressed & Pick<Character, "name">;

const openingLines = (character: SheetSubject, outfit: string | undefined): readonly string[] => {
  const { gender = null, name } = character;
  const looks = `Character description: ${dressOf(character).appearance}`;
  if (outfit === undefined) {
    return [
      `Real-world film casting photo sheet of ${name}, a real adult actor: the identity base sheet for this role.`,
      looks,
      ...identityLines(gender),
    ];
  }
  return [
    `Real-world film wardrobe turnaround photo sheet of ${name}, the same real adult actor in costume.`,
    SAME_PERSON_LINE,
    looks,
    `Outfit: ${outfit}. Every view wears exactly this outfit, in place of the clothes in image 1 and in the description. Tattoos and marks the outfit covers stay hidden; marks on exposed skin stay visible exactly where they are.`,
  ];
};

/** The outfit sheet, or without an outfit the identity sheet that it is drawn from. */
export const sheetPrompt = (character: SheetSubject, outfit?: string): string =>
  oneLine([...openingLines(character, outfit), ...SHEET_LINES]);
