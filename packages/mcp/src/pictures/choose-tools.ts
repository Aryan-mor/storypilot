import { z } from "zod";
import { chooseFacePhoto } from "@packages/core/characters/face-photo";
import { chooseLookReference } from "@packages/core/characters/look-reference";
import { chooseSheet } from "@packages/core/characters/sheets";
import { choosePlacePicture } from "@packages/core/places/place-pictures";
import { choosePicture, takeNewPlace, takeNewSheet } from "@packages/core/storyboard/storyboard";
import { chooseOutfit } from "@packages/core/worlds/outfit-pictures";
import { characterIdSchema, lookIdSchema } from "@packages/db/characters/character-id";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import { placeIdSchema } from "@packages/db/places/place-id";
import { scriptPlaceIdSchema } from "@packages/db/scripts/script-id";
import { ownKindIdSchema } from "@packages/db/worlds/world-id";
import { defineTool } from "../define-tool";
import { CHANGE } from "../hints";
import { done } from "../tool-result";
import { chosenPictureFields, readChosenPicture } from "./chosen-picture";
import { itemIdSchema } from "./item-id";

const OWN_PICTURE =
  "Give file (a picture on this computer) or picture (one that StoryPilot saved before).";
const WAITS = "It replaces the one that is there and waits for approval.";

export const CHOOSE_TOOLS = [
  defineTool({
    annotations: CHANGE,
    description: `Use a picture of your choice as the identity sheet of a character. ${OWN_PICTURE} ${WAITS}`,
    input: z.object({ ...chosenPictureFields, characterId: characterIdSchema }),
    name: "characters_chooseSheet",
    run: async (app, { characterId, ...chosen }) => {
      const file = await readChosenPicture(app.folder, chosen);
      return done(await chooseSheet(app, { characterId, kind: "identity" }, file));
    },
  }),
  defineTool({
    annotations: CHANGE,
    description: `Use a picture of your choice as the outfit sheet of a look. The identity sheet of the character must be approved first. ${OWN_PICTURE} ${WAITS}`,
    input: z.object({ ...chosenPictureFields, lookId: lookIdSchema }),
    name: "looks_chooseSheet",
    run: async (app, { lookId, ...chosen }) => {
      const file = await readChosenPicture(app.folder, chosen);
      return done(await chooseSheet(app, { kind: "outfit", lookId }, file));
    },
  }),
  defineTool({
    annotations: CHANGE,
    description: `Choose the face photo of a character: the identity sheet is then drawn with its face. A child takes none. ${OWN_PICTURE} The sheets and approvals that are there stay until a sheet is drawn again. characters_removeFacePhoto takes it away.`,
    input: z.object({ ...chosenPictureFields, characterId: characterIdSchema }),
    name: "characters_chooseFacePhoto",
    run: async (app, { characterId, ...chosen }) => {
      const file = await readChosenPicture(app.folder, chosen);
      return done(await chooseFacePhoto(app, characterId, file));
    },
  }),
  defineTool({
    annotations: CHANGE,
    description: `Choose the reference picture of a look, which its outfit sheet is then drawn after. A child takes none. ${OWN_PICTURE} It withdraws the approval of the outfit sheet.`,
    input: z.object({ ...chosenPictureFields, lookId: lookIdSchema }),
    name: "looks_chooseReference",
    run: async (app, { lookId, ...chosen }) => {
      const file = await readChosenPicture(app.folder, chosen);
      return done(await chooseLookReference(app, lookId, file));
    },
  }),
  defineTool({
    annotations: CHANGE,
    description: `Use a picture of your choice for a place. For a changed place, the picture of the place before must be approved first. ${OWN_PICTURE} ${WAITS}`,
    input: z.object({ ...chosenPictureFields, placeId: placeIdSchema }),
    name: "places_choosePicture",
    run: async (app, { placeId, ...chosen }) => {
      const file = await readChosenPicture(app.folder, chosen);
      return done(await choosePlacePicture(app, placeId, file));
    },
  }),
  defineTool({
    annotations: CHANGE,
    description: `Use a picture of your choice as the outfit picture of a kind of the user's own worlds. Only kinds of subject adult take one. ${OWN_PICTURE} It withdraws the approval of the sheets drawn with the old one.`,
    input: z.object({ ...chosenPictureFields, kindId: ownKindIdSchema }),
    name: "worlds_chooseOutfit",
    run: async (app, { kindId, ...chosen }) => {
      const file = await readChosenPicture(app.folder, chosen);
      return done(await chooseOutfit(app, kindId, file));
    },
  }),
  defineTool({
    annotations: CHANGE,
    description: `Use a picture of your choice for a place, the main picture of a scene or a shot of an episode, by its id from storyboard_get. Its waitingFor must be null; a shot with only drawWaitingFor can take one. ${OWN_PICTURE} ${WAITS}`,
    input: z.object({
      ...chosenPictureFields,
      episodeId: episodeIdSchema,
      itemId: itemIdSchema,
    }),
    name: "storyboard_choosePicture",
    run: async (app, { episodeId, itemId, ...chosen }) => {
      const file = await readChosenPicture(app.folder, chosen);
      return done(await choosePicture(app, episodeId, itemId, file));
    },
  }),
  defineTool({
    annotations: CHANGE,
    description:
      "Let an episode use the newer approved sheet of a character or look, shown as newPicture in the people of storyboard_get. Its main pictures and shots with that character then have to be drawn again.",
    input: z.object({
      characterId: characterIdSchema,
      episodeId: episodeIdSchema,
      lookId: lookIdSchema.nullable().describe("null for the character's own identity sheet"),
      picture: pictureNameSchema.describe("The newPicture that you looked at"),
    }),
    name: "storyboard_takeSheet",
    run: ({ db }, { episodeId, ...sheet }) => {
      takeNewSheet(db, episodeId, sheet);
    },
  }),
  defineTool({
    annotations: CHANGE,
    description:
      "Let an episode use the newer approved picture of a place, shown as newPicture in storyboard_get. The main pictures and shots in that place then have to be drawn again.",
    input: z.object({
      episodeId: episodeIdSchema,
      itemId: scriptPlaceIdSchema.describe("The id of the place in storyboard_get"),
      picture: pictureNameSchema.describe("The newPicture that you looked at"),
    }),
    name: "storyboard_takePlace",
    run: ({ db }, { episodeId, ...seen }) => {
      takeNewPlace(db, episodeId, seen);
    },
  }),
];
