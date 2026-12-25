import { oneLine } from "../pictures/one-line";

const STYLE_LINES = [
  "Grounded photorealistic 35mm cinema film still, vertical portrait 9:16 frame: candid film-frame framing, natural human proportions, natural skin texture and pores, shallow depth of field, authentic contemporary urban cinema lighting.",
  "Zero anime, manga, cartoon, illustration, cel-shading, painterly or 3D-render cues; no CGI gloss and no plastic or airbrushed AI hyperrealism.",
];

const NO_PEOPLE_LINE = "No people.";
const NO_FACES_LINE = "No faces, no figures, no silhouettes, no crowds.";
const NO_TEXT_LINE = "Zero text, signs, labels, or watermarks.";
const SAME_PEOPLE_LINE =
  "Each character is the same real person as in their attached references: keep face, hairstyle, skin tone, build and wardrobe identical; photograph them in the scene, never redraw or restyle them.";

interface PlaceWords {
  description: string;
  name: string;
}

/** The place without people, which every shot there is drawn from. */
export const placePrompt = ({ description, name }: PlaceWords): string =>
  oneLine([
    ...STYLE_LINES,
    `Location master reference of ${name}.`,
    `${NO_PEOPLE_LINE} ${NO_FACES_LINE}`,
    `Location description: ${description}`,
    "Even natural lighting.",
    NO_TEXT_LINE,
  ]);

/** A place after something changed there. Image 1 is the picture of the place before. */
export const changedPlacePrompt = ({ description, name }: PlaceWords): string =>
  oneLine([
    ...STYLE_LINES,
    `Location master reference of ${name}: the same place as Image 1, after something changed there.`,
    "Keep the camera position, framing, buildings, landmarks and light of Image 1. Change only what the description says, and show every vehicle and object that it names.",
    `${NO_PEOPLE_LINE} ${NO_FACES_LINE}`,
    `Location description: ${description}`,
    NO_TEXT_LINE,
  ]);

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
