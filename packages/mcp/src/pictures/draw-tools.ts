import path from "node:path";
import { z } from "zod";
import { startSheet } from "@packages/core/characters/sheets";
import { MAX_PICTURE_NOTE_LENGTH } from "@packages/core/pictures/picture-limits";
import type { PictureState } from "@packages/core/pictures/picture-maker";
import { startPlacePicture } from "@packages/core/places/place-pictures";
import { ITEM_KINDS } from "@packages/core/storyboard/storyboard";
import { drawOutfit } from "@packages/core/worlds/outfit-pictures";
import { characterIdSchema, lookIdSchema } from "@packages/db/characters/character-id";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { placeIdSchema } from "@packages/db/places/place-id";
import { ownKindIdSchema } from "@packages/db/worlds/world-id";
import { defineTool } from "../define-tool";
import { DISCARD, READ, SPEND, STOP } from "../hints";
import { SPENDS } from "../notes";
import { started } from "../tool-result";
import { itemIdSchema } from "./item-id";

const note = z
  .string()
  .trim()
  .max(MAX_PICTURE_NOTE_LENGTH)
  .optional()
  .describe("What to do differently this time");

const AFTER =
  "Returns at once. Watch it with pictures_status. The new picture waits for approval, and only one picture is drawn at a time.";

/** Without the bytes of the picture, which pictures_view shows. */
const describePicture = (state: PictureState) =>
  state.state === "done" ? { picture: path.basename(state.path), state: state.state } : state;

export const DRAW_TOOLS = [
  defineTool({
    annotations: SPEND,
    description: `Draw the identity sheet of a character. A face photo that was chosen is used. ${AFTER} ${SPENDS}`,
    input: z.object({ characterId: characterIdSchema, note }),
    name: "characters_drawSheet",
    run: async (app, { characterId, note: wish }) =>
      started(await startSheet(app, { characterId, kind: "identity" }, wish), "pictures_status"),
  }),
  defineTool({
    annotations: SPEND,
    description: `Draw the outfit sheet of a look. The identity sheet of the character must be approved first. ${AFTER} ${SPENDS}`,
    input: z.object({ lookId: lookIdSchema, note }),
    name: "looks_drawSheet",
    run: async (app, { lookId, note: wish }) =>
      started(await startSheet(app, { kind: "outfit", lookId }, wish), "pictures_status"),
  }),
  defineTool({
    annotations: SPEND,
    description: `Draw the picture of a place in the library. For a changed place, the picture of the place before must be approved first. ${AFTER} ${SPENDS}`,
    input: z.object({ note, placeId: placeIdSchema }),
    name: "places_drawPicture",
    run: async (app, { note: wish, placeId }) =>
      started(await startPlacePicture(app, placeId, wish), "pictures_status"),
  }),
  defineTool({
    annotations: SPEND,
    description: `Draw the outfit picture of one kind of a world of the user's own, from its words. Only kinds of subject adult take one, and the worlds of the app already have theirs. worlds_list shows the kinds and which have a picture. To do a whole world, call this for one kind after the other. A new picture withdraws the approval of the sheets drawn with the old one, and needs no approval of its own. Returns at once. Watch it with pictures_status. ${SPENDS}`,
    input: z.object({ kindId: ownKindIdSchema, note }),
    name: "worlds_drawOutfit",
    run: (app, { kindId, note: wish }) => started(drawOutfit(app, kindId, wish), "pictures_status"),
  }),
  defineTool({
    annotations: SPEND,
    description: `Draw pictures of an episode, one after another: places, the main pictures of scenes with two or more positions (kind scene) and shots. The script must be approved, and main pictures and shots also need approved character sheets and an approved place picture. A shot of a scene with a main picture also needs that one approved, unless it is a flashback cut-in or has no characters, so approve main pictures and then call again. Without itemId, everything that is missing and ready is drawn, or only places, main pictures or shots with kind. With itemId (from storyboard_get), that one is drawn, also again. It stops at the first failure and never tries again by itself. Returns at once. Watch it with pictures_status. ${SPENDS}`,
    input: z.object({
      episodeId: episodeIdSchema,
      itemId: itemIdSchema.optional(),
      kind: z.enum(ITEM_KINDS).optional(),
      note,
    }),
    name: "storyboard_draw",
    run: async ({ queue }, { episodeId, itemId, kind, note: wish }) => {
      if (wish && !itemId) {
        throw new Error("A note is only for one picture. Give its itemId too");
      }
      return started(await queue.draw(episodeId, { itemId, kind, note: wish }), "pictures_status");
    },
  }),
  defineTool({
    annotations: READ,
    description:
      "Read what is being drawn. picture is the single picture that is drawn now or was drawn last: working, done (with its name), failed or idle. queue is the drawing of an episode: drawing, paused (with the problem that paused it) or idle. isWarning means that Google Flow showed a warning, which holds back Flow only and which only the user can lift, on tabgate's own page.",
    input: z.object({}),
    name: "pictures_status",
    run: ({ pictures, queue }) => ({
      picture: describePicture(pictures.state()),
      queue: queue.state(),
    }),
  }),
  defineTool({
    annotations: STOP,
    description:
      "Stop the drawing: the queue of an episode and the picture that is being drawn, also one that the user started. A picture that the service already works on may still be billed.",
    input: z.object({}),
    name: "pictures_stop",
    run: ({ pictures, queue }) => {
      queue.stop();
      pictures.stop();
    },
  }),
  defineTool({
    annotations: DISCARD,
    description:
      "Clear the drawing queue of an episode: forget why it paused. It deletes no pictures, and storyboard_draw draws what is still missing. A pause for a warning of Google Flow cannot be cleared here: the user has to look at the site and lift it on tabgate's own page.",
    input: z.object({}),
    name: "pictures_clearQueue",
    run: ({ queue }) => {
      const state = queue.state();
      if (state.state === "drawing") {
        throw new Error("The queue is drawing. Stop it with pictures_stop first");
      }
      if (state.state === "paused" && state.isWarning) {
        throw new Error(
          "Google Flow showed a warning. Only the user can lift it, on tabgate's own page, after looking at the site",
        );
      }
      queue.clear();
    },
  }),
];
