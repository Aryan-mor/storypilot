import type { Subject } from "@packages/db/worlds/worlds";
import { oneLine } from "../pictures/one-line";
import type { World } from "../worlds/world";

export const NO_PEOPLE_LINE = "No people.";
export const NO_TEXT_LINE = "Zero text, signs, labels, or watermarks.";
export const CROPPABLE_LINE =
  "Compose with clean headroom and crisp detail on faces, hands, and key objects so tighter medium, close-up, and insert crops stay sharp and balanced.";

interface ShotWords {
  /** True when later shots reuse this picture with tighter crops. */
  croppable?: boolean | undefined;
  /** Who is in the picture, in the order of their reference pictures. */
  names: readonly string[];
  picture: string;
  place: string;
  /** What each of them is, in the order of the names. Left out, all are adults. */
  subjects?: readonly Subject[];
  time: string;
  world: World;
}

const TRAITS: Record<Subject, string> = {
  adult: "face, body, hair and clothing",
  animal: "shape, coat, colours and markings",
  child: "face, hair, size and clothing",
};

/** A child decides the words of the whole picture. An animal among adults keeps their style. */
const wordsOf = ({ shot, variants }: World, subjects: readonly Subject[]): World["shot"] => {
  if (subjects.includes("child")) {
    return variants.child.shot;
  }
  if (!subjects.includes("animal")) {
    return shot;
  }
  const { sameCharacters } = variants.animal.shot;
  return subjects.every((subject) => subject === "animal")
    ? variants.animal.shot
    : { sameCharacters, style: shot.style };
};

/** The reference pictures are the sheet of each name, then the place. */
export const shotPrompt = ({
  croppable = false,
  names,
  picture,
  place,
  subjects = [],
  time,
  world,
}: ShotWords): string => {
  const { sameCharacters, style } = wordsOf(world, subjects);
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
            (name, index) =>
              `${name}: ${TRAITS[subjects[index] ?? "adult"]} from Image ${index + 1}.`,
          ),
        ];
  return oneLine([
    ...style,
    `Scene: ${picture}`,
    `Time and light: ${time}.`,
    ...peopleLines,
    `Reference images: ${references.map((label, index) => `Image ${index + 1}: ${label}.`).join(" ")}`,
    `Keep the exact same place, layout and landmarks as Image ${references.length}. Every vehicle and object in it stays where it is and in the same condition, with the same damage, unless the scene says otherwise; only the camera moves to the framing of this shot.`,
    ...(croppable ? [CROPPABLE_LINE] : []),
    NO_TEXT_LINE,
  ]);
};
