import { z } from "zod";
import { approveCharacterSheet } from "@packages/core/characters/sheets";
import { approvePlacePicture } from "@packages/core/places/place-pictures";
import { approvePictures } from "@packages/core/storyboard/storyboard";
import { characterIdSchema, lookIdSchema } from "@packages/db/characters/character-id";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import { placeIdSchema } from "@packages/db/places/place-id";
import { scriptPlaceIdSchema, shotIdSchema } from "@packages/db/scripts/script-id";
import { defineTool } from "../define-tool";
import { APPROVE } from "../hints";
import { APPROVES } from "../notes";

const seen = pictureNameSchema.describe(
  "The name of the picture that you looked at. A picture that was replaced since is not approved",
);

export const PICTURE_APPROVE_TOOLS = [
  defineTool({
    annotations: APPROVE,
    description: `Approve the identity sheet of a character. Shots and outfit sheets need it. ${APPROVES}`,
    input: z.object({ characterId: characterIdSchema, picture: seen }),
    name: "characters_approveSheet",
    run: ({ db }, { characterId, picture }) => {
      approveCharacterSheet(db, { characterId, kind: "identity" }, picture);
    },
  }),
  defineTool({
    annotations: APPROVE,
    description: `Approve the outfit sheet of a look. The identity sheet must be approved, and the outfit sheet must be drawn from the current one. ${APPROVES}`,
    input: z.object({ lookId: lookIdSchema, picture: seen }),
    name: "looks_approveSheet",
    run: ({ db }, { lookId, picture }) => {
      approveCharacterSheet(db, { kind: "outfit", lookId }, picture);
    },
  }),
  defineTool({
    annotations: APPROVE,
    description: `Approve the picture of a place in the library. ${APPROVES}`,
    input: z.object({ picture: seen, placeId: placeIdSchema }),
    name: "places_approvePicture",
    run: ({ db }, { picture, placeId }) => {
      approvePlacePicture(db, placeId, picture);
    },
  }),
  defineTool({
    annotations: APPROVE,
    description: `Approve pictures of places and shots of an episode, by their id (as itemId) and picture from storyboard_get. All of them are approved, or none when one cannot be. ${APPROVES}`,
    input: z.object({
      episodeId: episodeIdSchema,
      pictures: z
        .array(z.object({ itemId: z.union([scriptPlaceIdSchema, shotIdSchema]), picture: seen }))
        .min(1),
    }),
    name: "storyboard_approvePictures",
    run: ({ db }, { episodeId, pictures }) => {
      approvePictures(db, episodeId, pictures);
    },
  }),
];
