import type { PlaceText } from "@packages/db/places/query";
import type { Place } from "@packages/db/places/table";
import { oneLine } from "../pictures/one-line";
import { NO_PEOPLE_LINE, NO_TEXT_LINE } from "../storyboard/prompts";
import { WORLDS } from "../worlds/worlds";

const NO_FACES_LINE = "No faces, no figures, no silhouettes, no crowds.";

type DrawnPlace = PlaceText & Pick<Place, "world">;

/** The place without people, which every shot there is drawn from. */
export const placePrompt = ({ description, name, world }: DrawnPlace): string =>
  oneLine([
    ...WORLDS[world].shot.style,
    `Location master reference of ${name}.`,
    `${NO_PEOPLE_LINE} ${NO_FACES_LINE}`,
    `Location description: ${description}`,
    "Even natural lighting.",
    NO_TEXT_LINE,
  ]);

/** A place after something changed there. Image 1 is the picture of the place before. */
export const changedPlacePrompt = ({ description, name, world }: DrawnPlace): string =>
  oneLine([
    ...WORLDS[world].shot.style,
    `Location master reference of ${name}: the same place as Image 1, after something changed there.`,
    "Keep the camera position, framing, buildings, landmarks and light of Image 1. Change only what the description says, and show every vehicle and object that it names.",
    `${NO_PEOPLE_LINE} ${NO_FACES_LINE}`,
    `Location description: ${description}`,
    NO_TEXT_LINE,
  ]);
