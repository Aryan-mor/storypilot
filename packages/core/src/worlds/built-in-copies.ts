import type { BuiltInKind, BuiltInWorld, Medium } from "@packages/db/worlds/worlds";
import { ANIME_LOOK } from "./anime";
import { WEBTOON_LOOK } from "./webtoon";

interface WorldCopy {
  background: string;
  /** Only what a copy does not add by itself to every kind. */
  bodies: Partial<Record<BuiltInKind, string>>;
  face: string;
  medium: Medium;
  style: string;
}

/** The words that a copy of a world of the app starts with. */
export const BUILT_IN_COPIES: Record<BuiltInWorld, WorldCopy> = {
  anime: {
    ...ANIME_LOOK,
    bodies: {
      demon:
        "An adult humanoid demon standing on two legs: horns, pointed ears, small fangs, clawed hands and an unnatural skin colour, exactly as described. The whole horns stay inside the frame in every view.",
    },
    medium: "drawing",
  },
  // The prompts of Real are longer than a world of the user can hold, so this is their core.
  real: {
    background: "",
    bodies: {},
    face: "",
    medium: "photo",
    style:
      "Grounded 35mm cinema film still with candid framing, shallow depth of field and authentic contemporary urban cinema lighting.",
  },
  webtoon: { ...WEBTOON_LOOK, bodies: {}, medium: "drawing" },
};
