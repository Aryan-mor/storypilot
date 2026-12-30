import { MAX_REFERENCES } from "@packages/protocol/limits";
import { MAX_LOOK_NAME_LENGTH, MAX_OUTFIT_LENGTH } from "../characters/character-limits";
import { MAX_PLACE_DESCRIPTION_LENGTH, MAX_PLACE_NAME_LENGTH } from "../places/place-limits";

export const MAX_IDEA_LENGTH = 4000;
export const MAX_NOTES_LENGTH = 2000;

/** What Gemini is asked for. A script outside of it is still accepted. */
export const WANTED_SHOTS = { max: 28, min: 12 } as const;
export const WANTED_SECONDS = { max: 120, min: 60 } as const;

export const MAX_SHOTS = 60;
export const MAX_PLACES = 10;
export const MAX_LOOKS = 10;
/** Flow gets the sheet of each person and the place as reference pictures. */
export const MAX_PEOPLE = MAX_REFERENCES - 1;
export const MAX_LINES = 8;
export const OPTION_COUNT = { max: 3, min: 2 } as const;

/** What Gemini is told. The user may write a longer place, up to the limit of a place. */
export const WANTED_PLACE_DESCRIPTION_LENGTH = 1000;

/** What Gemini is told of the outfit of an existing look, so that long ones fit in one message. */
export const KNOWN_OUTFIT_LENGTH = 1500;

/** In characters. A picture and its place share one prompt in Flow, which has a limit too. */
export const TEXT_LENGTHS = {
  hook: 100,
  lineText: 400,
  lookName: MAX_LOOK_NAME_LENGTH,
  option: 80,
  outfit: MAX_OUTFIT_LENGTH,
  picture: 1500,
  placeDescription: MAX_PLACE_DESCRIPTION_LENGTH,
  placeName: MAX_PLACE_NAME_LENGTH,
  follow: 200,
  question: 150,
  style: 100,
  teaser: 150,
  time: 200,
} as const;
