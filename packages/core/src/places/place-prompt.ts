import type { PlaceText } from "@packages/db/places/query";
import { oneLine } from "../pictures/one-line";
import { NO_PEOPLE_LINE, NO_TEXT_LINE } from "../storyboard/prompts";
import type { World } from "../worlds/world";

const NO_FACES_LINE = "No faces, no figures, no silhouettes, no crowds.";

/** The place without people, which every shot there is drawn from. */
export const placePrompt = (world: World, { description, name }: PlaceText): string =>
  oneLine([
    ...world.place,
    `Location master reference of ${name}.`,
    `${NO_PEOPLE_LINE} ${NO_FACES_LINE}`,
    `Location description: ${description}`,
    "Even natural lighting.",
    NO_TEXT_LINE,
  ]);

/** A place after something changed there. Image 1 is the picture of the place before. */
export const changedPlacePrompt = (world: World, { description, name }: PlaceText): string =>
  oneLine([
    ...world.place,
    `Location master reference of ${name}: the same place as Image 1, after something changed there.`,
    "Keep the camera position, framing, buildings, landmarks and light of Image 1. Change only what the description says, and show every vehicle and object that it names.",
    `${NO_PEOPLE_LINE} ${NO_FACES_LINE}`,
    `Location description: ${description}`,
    NO_TEXT_LINE,
  ]);
