import type { WorldId } from "@packages/db/worlds/worlds";
import { oneLine } from "../pictures/one-line";
import { WORLDS } from "../worlds/worlds";

export const NO_PEOPLE_LINE = "No people.";
export const NO_TEXT_LINE = "Zero text, signs, labels, or watermarks.";

interface ShotWords {
  /** Who is in the picture, in the order of their reference pictures. */
  names: readonly string[];
  picture: string;
  place: string;
  time: string;
  world: WorldId;
}

/** The reference pictures are the sheet of each name, then the place. */
export const shotPrompt = ({ names, picture, place, time, world }: ShotWords): string => {
  const { sameCharacters, style } = WORLDS[world].shot;
  const references = [
    ...names.map((name) => `${name} outfit reference (turnaround sheet)`),
    `Location master reference (${place})`,
  ];
  const peopleLines =
    names.length === 0
      ? [NO_PEOPLE_LINE]
      : [
          `Characters: ${names.join("; ")}.`,
          sameCharacters,
          ...names.map(
            (name, index) => `${name}: face, body, hair and clothing from Image ${index + 1}.`,
          ),
        ];
  return oneLine([
    ...style,
    `Scene: ${picture}`,
    `Time and light: ${time}.`,
    ...peopleLines,
    `Reference images: ${references.map((label, index) => `Image ${index + 1}: ${label}.`).join(" ")}`,
    `Keep the exact same place, layout and landmarks as Image ${references.length}. Every vehicle and object in it stays where it is and in the same condition, with the same damage, unless the scene says otherwise; only the camera moves to the framing of this shot.`,
    NO_TEXT_LINE,
  ]);
};
