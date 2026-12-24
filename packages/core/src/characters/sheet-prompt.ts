import type { CharacterText } from "@packages/db/characters/query";
import type { SheetKind } from "@packages/db/characters/sheet-kinds";

const IDENTITY_LINES = [
  "Show the adult character's age, build, skin tone, hair, eyes and facial features exactly as described, with every tattoo or scar at its exact body location.",
  "Clothing: neutral fitted athletic basewear only: a plain matte gray tank top and mid-thigh gray athletic shorts, barefoot, no jewelry, relaxed neutral A-pose.",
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

const openingLines = (
  kind: SheetKind,
  { description, name, outfit }: CharacterText,
): readonly string[] => {
  const looks = `Character description: ${description}`;
  switch (kind) {
    case "identity": {
      return [
        `Real-world film casting photo sheet of ${name}, a real adult actor: the identity base sheet for this role.`,
        looks,
        ...IDENTITY_LINES,
      ];
    }
    case "outfit": {
      return [
        `Real-world film wardrobe turnaround photo sheet of ${name}, the same real adult actor in costume.`,
        SAME_PERSON_LINE,
        looks,
        `Outfit: ${outfit}. Every view wears exactly this outfit. Tattoos and marks the outfit covers stay hidden; marks on exposed skin stay visible exactly where they are.`,
      ];
    }
  }
};

/** One line, because that is how these prompts were tried in Flow. */
export const sheetPrompt = (kind: SheetKind, character: CharacterText): string =>
  [...openingLines(kind, character), ...SHEET_LINES].join(" ").replaceAll(/\s+/g, " ");
