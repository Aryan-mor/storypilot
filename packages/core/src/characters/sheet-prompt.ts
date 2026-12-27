import type { Gender } from "@packages/db/characters/genders";
import type { Character } from "@packages/db/characters/table";
import { oneLine } from "../pictures/one-line";

/** Says in words what the clothing picture of each gender shows. */
const PICTURED_CLOTHES: Record<Gender, string> = {
  man: "only short charcoal athletic shorts, with a bare torso",
  woman: "a charcoal sports bra and short athletic shorts, nothing over them",
};

/** What a character wears when their description names no clothes. */
export const defaultClothes = (gender: Gender | null): string =>
  gender ? PICTURED_CLOTHES[gender] : "a plain white T-shirt, dark blue jeans and white sneakers";

const clothingLine = (gender: Gender | null): string => {
  const rule = "Clothing: exactly the clothes that the character description names.";
  const unnamed = `${rule} When it names none: ${defaultClothes(gender)}`;
  return gender
    ? `${unnamed}, as in image 1. Take only clothes from it, and nothing when the description names clothes.`
    : `${unnamed}.`;
};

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

type SheetSubject = Pick<Character, "description" | "name"> & { gender?: Gender | null };

const openingLines = (
  { description, gender = null, name }: SheetSubject,
  outfit: string | undefined,
): readonly string[] => {
  const looks = `Character description: ${description}`;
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
