import { CHILDREN, PEOPLE, SHEET_VIEWS } from "./shared-words";
import { subjectWords } from "./subject-words";
import type { World } from "./world";

const LOOK = [
  "Grounded photorealistic 35mm cinema film still, vertical portrait 9:16 frame: candid film-frame framing, natural human proportions, natural skin texture and pores, shallow depth of field, authentic contemporary urban cinema lighting.",
  "Zero anime, manga, cartoon, illustration, cel-shading, painterly or 3D-render cues; no CGI gloss and no plastic or airbrushed AI hyperrealism.",
] as const;

const ANIMAL_LOOK = [
  "Grounded photorealistic 35mm cinema film still, vertical portrait 9:16 frame: candid film-frame framing, true-to-life proportions and textures, shallow depth of field, natural light.",
  LOOK[1],
] as const;

export const REAL: World = {
  name: "Real",
  kinds: { ...PEOPLE, ...CHILDREN },
  pictureWord: "photorealistic",
  place: LOOK,
  sheet: {
    identityDetails:
      "Show the adult character's age, build, skin tone, hair, eyes and facial features exactly as described, with every tattoo or scar at its exact body location.",
    identityTitle: (name) =>
      `Real-world film casting photo sheet of ${name}, a real adult actor: the identity base sheet for this role.`,
    lockedOutfit: (clothes) =>
      `Outfit (locked): dress the character in exactly the outfit of image 1, ${clothes}, with the same cut, color and fabric, in place of any clothes that the description names. Use image 1 for clothing only, never its background or layout.`,
    lines: [
      "Layout: one single cohesive 60/40 master reference sheet of the same real person, photographed as a film casting and wardrobe turnaround photo sheet: full-body views plus headshots of one actor.",
      ...SHEET_VIEWS,
      "Clean neutral light-gray seamless studio backdrop with soft natural studio lighting, sharp focus, shot on 35mm; no scenery, no other people, no props, no text, no labels, no watermark.",
      "Photorealistic 35mm film casting and wardrobe photography of one real person, not a drawing: natural skin texture with visible pores, natural human proportions, true-to-life color.",
      "Zero anime, manga, cartoon, illustration, cel-shading, painterly or 3D-render cues; no CGI gloss and no plastic or airbrushed AI hyperrealism.",
    ],
    outfitTitle: (name) =>
      `Real-world film wardrobe turnaround photo sheet of ${name}, the same real adult actor in costume.`,
    sameCharacter:
      "Image 1 is the identity reference. Photograph this exact same real person: same face, body build, skin tone, hair, tattoos and distinctive marks. Do not alter facial features or proportions.",
  },
  shot: {
    sameCharacters:
      "Each character is the same real person as in their attached references: keep face, hairstyle, skin tone, build and wardrobe identical; photograph them in the scene, never redraw or restyle them.",
    style: LOOK,
  },
  variants: subjectWords({
    avoid: "Not a drawing, cartoon or 3D render, and no plastic or airbrushed look.",
    sheet: {
      animal: "Photorealistic studio animal photography with true-to-life color.",
      child: "Photorealistic family photography with natural skin texture and true-to-life color.",
    },
    shot: { animal: ANIMAL_LOOK, child: LOOK },
  }),
};
