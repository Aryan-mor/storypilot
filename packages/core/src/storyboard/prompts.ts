import type { ScenePosition } from "@packages/db/scripts/position-query";
import type { Subject } from "@packages/db/worlds/worlds";
import { oneLine } from "../pictures/one-line";
import type { World } from "../worlds/world";

export const NO_PEOPLE_LINE = "No people.";
export const NO_TEXT_LINE = "Zero text, signs, labels, or watermarks.";
export const CROPPABLE_LINE =
  "Compose with clean headroom and crisp detail on faces, hands, and key objects so tighter medium, close-up, and insert crops stay sharp and balanced.";

export interface NamedPosition extends ScenePosition {
  name: string;
}

/** "Ida (left): seated by the door; Tom (right): standing". */
export const positionList = (positions: readonly NamedPosition[]): string =>
  positions
    .map(({ name, side, spot }) => `${name} (${side}): ${spot.replace(/\.+$/, "")}`)
    .join("; ");

interface ShotWords {
  /** True when later shots reuse this picture with tighter crops. */
  croppable?: boolean | undefined;
  /** Who is in the picture, in the order of their reference pictures. */
  names: readonly string[];
  /** Locks the shot to the main picture of its scene, which is then its last reference. */
  lock?: SceneLock | undefined;
  picture: string;
  place: string;
  /** What each of them is, in the order of the names. Left out, all are adults. */
  subjects?: readonly Subject[];
  time: string;
  world: World;
}

export interface SceneLock {
  /** Those of the others whose sheets are sent too, in the order of their reference pictures. */
  background: readonly string[];
  /** Everybody in the scene from the viewer's left to right. `isShown` when the shot has them. */
  positions: readonly (NamedPosition & { isShown: boolean })[];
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

const peopleLines = (
  names: readonly string[],
  subjects: readonly Subject[],
  sameCharacters: string,
): string[] =>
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

/** The sheet of each name, then the picture of the place or of the scene. */
const referenceLabels = (names: readonly string[], last: string): string[] => [
  ...names.map((name) => `${name} outfit reference (turnaround sheet)`),
  last,
];

const referenceLine = (labels: readonly string[]): string =>
  `Reference images: ${labels.map((label, index) => `Image ${index + 1}: ${label}.`).join(" ")}`;

/** Where somebody else is, compared with the subjects of the shot. Nothing when none of those has a place. */
const directionOf = (index: number, shown: readonly number[]): string => {
  if (shown.length === 0) {
    return "";
  }
  if (index < Math.min(...shown)) {
    return " (to the left)";
  }
  return index > Math.max(...shown) ? " (to the right)" : " (between them)";
};

/** A shot names its subjects only, but a wide frame also shows the seats of the others. */
const otherPeopleLines = ({ background, positions }: SceneLock, image: number): string[] => {
  const firstSheet = image - background.length;
  const sheets = background.map((name, index) => `${name} in Image ${firstSheet + index}`);
  const shown = positions.flatMap(({ isShown }, index) => (isShown ? [index] : []));
  const others = positions.flatMap(({ isShown, name }, index) =>
    isShown ? [] : [`${name}${directionOf(index, shown)}`],
  );
  return others.length === 0
    ? []
    : [
        `Also there, each still in their own place: ${others.join(", ")}.`,
        "A close-up or medium close-up is framed tightly, from the chest up, so that the chairs of the others stay outside the frame.",
        `Check every chair and place that the finished frame shows: whoever belongs there is in it, with the same face, hair, clothes and seat as in Image ${image}, even if the scene text does not name them. They can be cut by the edge of the frame or softly blurred.`,
        ...(sheets.length > 0
          ? [
              `When they are in the frame, their face, hair and clothes are exactly those of their own sheet: ${sheets.join(", ")}. A sheet is no reason to show them.`,
            ]
          : []),
        `They stay at the same table or spot, and as near to the subjects or as far from them, as in Image ${image}: nobody moves to another table. Each person is in the picture only once.`,
        "Their place is never shown empty: no empty chair or table stands in for them, and there is no second table.",
      ];
};

/** For somebody in the picture who has no position, such as a waiter who comes by. */
const extraLines = ({ positions }: SceneLock, names: readonly string[]): string[] =>
  names
    .filter((name) => !positions.some((position) => position.name === name))
    .map((name) => `${name} has no fixed position: place them as the scene text says.`);

const lockLines = (lock: SceneLock, names: readonly string[], image: number): string[] => [
  `Positions in this scene, from the viewer's left to right: ${positionList(lock.positions)}. Nobody changes side or order. Everybody stays at the same table, seat or spot as in Image ${image}: who is behind something stays behind it. Where the scene text gives somebody in this picture another pose, such as standing up or sitting down, the scene text wins.`,
  `The subjects of this picture: ${names.join(", ")}.`,
  ...extraLines(lock, names),
  ...otherPeopleLines(lock, image),
  `Take the place, furniture, light and positions from Image ${image}, not its framing: the framing is that of the scene text.`,
];

/** The reference pictures are the sheet of each name, then the place or the main picture. */
export const shotPrompt = ({
  croppable = false,
  lock,
  names,
  picture,
  place,
  subjects = [],
  time,
  world,
}: ShotWords): string => {
  const { sameCharacters, style } = wordsOf(world, subjects);
  const last = lock
    ? `Main picture of this scene, with everyone in place (${place})`
    : `Location master reference (${place})`;
  const references = referenceLabels([...names, ...(lock?.background ?? [])], last);
  return oneLine([
    ...style,
    `Scene: ${picture}`,
    `Time and light: ${time}.`,
    ...peopleLines(names, subjects, sameCharacters),
    referenceLine(references),
    `Keep the exact same place, layout and landmarks as Image ${references.length}. Every vehicle and object in it stays where it is and in the same condition, with the same damage, unless the scene says otherwise; only the camera moves to the framing of this shot.`,
    ...(lock ? lockLines(lock, names, references.length) : []),
    ...(croppable ? [CROPPABLE_LINE] : []),
    NO_TEXT_LINE,
  ]);
};

interface SceneWords {
  place: string;
  /** From the viewer's left to right, which is also the order of their reference pictures. */
  positions: readonly NamedPosition[];
  /** What each of them is, in the same order. */
  subjects: readonly Subject[];
  time: string;
  world: World;
}

/** The main picture of a scene. The reference pictures are the sheet of each person, then the place. */
export const scenePrompt = ({ place, positions, subjects, time, world }: SceneWords): string => {
  const { sameCharacters, style } = wordsOf(world, subjects);
  const names = positions.map(({ name }) => name);
  const references = referenceLabels(names, `Location master reference (${place})`);
  return oneLine([
    ...style,
    "Scene: a wide shot of everybody in their place, composed for vertical 9:16, everyone fully in the frame, each face clearly visible and not covered by another person or object.",
    `Positions from the viewer's left to right: ${positionList(positions)}.`,
    `Time and light: ${time}.`,
    ...peopleLines(names, subjects, sameCharacters),
    referenceLine(references),
    `Keep the exact same place, layout, landmarks and camera side as Image ${references.length}.`,
    `Exactly ${String(names.length)} people, no others.`,
    NO_TEXT_LINE,
  ]);
};
