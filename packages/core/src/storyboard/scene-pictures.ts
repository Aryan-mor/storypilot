import type { PersonContent, SavedScene, SavedShot } from "@packages/db/scripts/query";
import { MAX_REFERENCES } from "@packages/pictures/picture-limits";
import {
  episodeDrawing,
  factsOf,
  NOTHING_DRAWN,
  personOf,
  pictureBlocker,
  savedState,
  sheetsOf,
  unsafeWords,
  type Context,
  type DrawableItem,
  type StoryboardPerson,
  type StoryboardPlace,
} from "./drawable";
import { positionList, scenePrompt, type NamedPosition } from "./prompts";

/** One person alone has nobody to change places with. */
const MIN_POSITIONS = 2;

export const hasMainPicture = ({ positions }: SavedScene): boolean =>
  positions.length >= MIN_POSITIONS;

/**
 * What each of them wears: as in the first shot of the scene that shows them, or their own clothes.
 * A flashback cut-in shows the clothes of another time.
 */
export const mainPeople = ({ positions, shots }: SavedScene): PersonContent[] => {
  const shown = shots.flatMap(({ characters, isFlashback }) => (isFlashback ? [] : characters));
  return positions.map(
    ({ characterId }) =>
      shown.find(({ id }) => id === characterId) ?? { id: characterId, look: null },
  );
};

export interface MainPicture {
  /** A child is among the people of the scene, so also in the picture. */
  hasChild: boolean;
  item: DrawableItem;
  /** In the clothes of this scene, in the order of the positions. */
  people: readonly StoryboardPerson[];
  positions: readonly NamedPosition[];
  /** The number of its scene. */
  number: number;
}

interface SceneSource {
  /** One-based place of the scene in the script. */
  number: number;
  place: StoryboardPlace;
  scene: SavedScene;
}

export const readMainPicture = (
  context: Context,
  { number, place, scene }: SceneSource,
): MainPicture => {
  const { item, used } = place;
  const { id, time } = scene;
  const positions = scene.positions.map((position) => ({
    ...position,
    name: factsOf(context, position.characterId).name,
  }));
  const people = mainPeople(scene)
    .map((person) => personOf(context, person))
    .filter((person) => person !== undefined);
  const sheets = sheetsOf(people);
  const subjects = positions.map(({ characterId }) => factsOf(context, characterId).subject);
  const hasChild = subjects.includes("child");
  const prompt = scenePrompt({
    place: item.title,
    positions,
    subjects,
    time,
    world: context.world,
  });
  const drawing =
    used && sheets.length === positions.length
      ? episodeDrawing({
          hasChild,
          kind: "scene",
          place: used,
          prompt,
          sheets,
          words: [
            time,
            ...positions.flatMap(({ characterId, side, spot }) => [characterId, side, spot]),
          ],
        })
      : null;
  return {
    hasChild,
    item: {
      ...NOTHING_DRAWN,
      ...savedState(context, drawing),
      description: positionList(positions),
      id,
      kind: "scene",
      source: item.title,
      title: `Scene ${String(number)}`,
      waitingFor: pictureBlocker(context, people, item) ?? (hasChild ? unsafeWords(prompt) : null),
    },
    number,
    people,
    positions,
  };
};

/** The main picture that a shot is locked to. A flashback cut-in and an empty shot have none. */
export const lockOf = (
  main: MainPicture | undefined,
  { characters, isFlashback }: SavedShot,
): MainPicture | undefined => (isFlashback || characters.length === 0 ? undefined : main);

/**
 * The others of the scene whose sheets are sent with a locked shot, as many as fit beside the sheets
 * of the shot and the main picture, where they are too small to copy a face from.
 */
export const backgroundPeople = (
  { people }: MainPicture,
  shown: readonly PersonContent[],
): StoryboardPerson[] =>
  people
    .filter(
      ({ characterId, picture }) => picture !== null && !shown.some(({ id }) => id === characterId),
    )
    .slice(0, Math.max(0, MAX_REFERENCES - 1 - shown.length));
