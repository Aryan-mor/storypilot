import { oneLine } from "../pictures/one-line";

export const STYLE_LINES = [
  "Grounded photorealistic 35mm cinema film still, vertical portrait 9:16 frame: candid film-frame framing, natural human proportions, natural skin texture and pores, shallow depth of field, authentic contemporary urban cinema lighting.",
  "Zero anime, manga, cartoon, illustration, cel-shading, painterly or 3D-render cues; no CGI gloss and no plastic or airbrushed AI hyperrealism.",
];

export const NO_PEOPLE_LINE = "No people.";
export const NO_TEXT_LINE = "Zero text, signs, labels, or watermarks.";
const SAME_PEOPLE_LINE =
  "Each character is the same real person as in their attached references: keep face, hairstyle, skin tone, build and wardrobe identical; photograph them in the scene, never redraw or restyle them.";

interface ShotWords {
  /** Who is in the picture, in the order of their reference pictures. */
  names: readonly string[];
  picture: string;
  place: string;
  time: string;
}

/** The reference pictures are the outfit sheet of each name, then the place. */
export const shotPrompt = ({ names, picture, place, time }: ShotWords): string => {
  const references = [
    ...names.map((name) => `${name} outfit reference (turnaround sheet)`),
    `Location master reference (${place})`,
  ];
  const peopleLines =
    names.length === 0
      ? [NO_PEOPLE_LINE]
      : [
          `Characters: ${names.join("; ")}.`,
          SAME_PEOPLE_LINE,
          ...names.map(
            (name, index) => `${name}: face, body, hair and clothing from Image ${index + 1}.`,
          ),
        ];
  return oneLine([
    ...STYLE_LINES,
    `Scene: ${picture}`,
    `Time and light: ${time}.`,
    ...peopleLines,
    `Reference images: ${references.map((label, index) => `Image ${index + 1}: ${label}.`).join(" ")}`,
    `Keep the exact same place, layout and landmarks as Image ${references.length}. Every vehicle and object in it stays where it is and in the same condition, with the same damage, unless the scene says otherwise; only the camera moves to the framing of this shot.`,
    NO_TEXT_LINE,
  ]);
};
