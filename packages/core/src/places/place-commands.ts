import { z } from "zod";
import type { Database } from "@packages/db/database";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { placeIdSchema, type PlaceId } from "@packages/db/places/place-id";
import {
  deletePlace,
  findPlaceByName,
  insertPlace,
  listChangedPlaces,
  listEpisodePlaces,
  listPlaces,
  listProjectsOfPlace,
  updatePlace,
  withdrawPlace,
} from "@packages/db/places/query";
import type { Place } from "@packages/db/places/table";
import { isPlaceInScript } from "@packages/db/scripts/query";
import { worldIdSchema } from "@packages/db/worlds/world-id";
import { defineCommand } from "../define-command";
import { addToPlaces } from "../episodes/choose-places";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { nameSchema } from "../name-schema";
import { mustFindStory } from "../stories/must-find-story";
import { worldOfNew } from "../worlds/check-world";
import { mustFindPlace } from "./must-find-place";
import { MAX_PLACE_DESCRIPTION_LENGTH, MAX_PLACE_NAME_LENGTH } from "./place-limits";
import { readPlaceState } from "./place-pictures";

const TEXT = {
  description: nameSchema("Describe the place", MAX_PLACE_DESCRIPTION_LENGTH).describe(
    "The place without people, in English: its fixed landmarks, what stands there, and where. For a changed place, what is there after the change.",
  ),
  name: nameSchema("Give the place a name", MAX_PLACE_NAME_LENGTH).describe(
    "A short name that no other place has",
  ),
};

const describePlace = (db: Database, { id }: Pick<Place, "id">) => {
  const place = mustFindPlace(db, id);
  const { changedFrom, isOutdated, waitingFor } = readPlaceState(db, place);
  return {
    ...place,
    changedFrom,
    isOutdated,
    projectIds: listProjectsOfPlace(db, id),
    waitingFor,
  };
};

const checkName = (db: Database, name: string, id?: PlaceId): void => {
  const other = findPlaceByName(db, name);
  if (other && other.id !== id) {
    throw new Error(`There is already a place with the name "${name}"`);
  }
};

export const PLACE_COMMANDS = {
  "places.create": defineCommand({
    description:
      "Add a place to the library, which all projects share. With episodeId, that episode and its project use it too. A place that something changed for good, such as a crash, is a place of its own with changedFromId, and is drawn from the picture of the place before. Time of day and weather belong to a scene, not to a place. Its picture is drawn and approved afterwards, by the user in the app or with places_drawPicture and places_approvePicture. The world of a place cannot be changed later.",
    effect: "write",
    input: z.object({
      ...TEXT,
      changedFromId: placeIdSchema.optional(),
      episodeId: episodeIdSchema.optional(),
      world: worldIdSchema
        .optional()
        .describe(
          "From worlds.list. Left out, it is that of the episode or of the place before, or else real",
        ),
    }),
    run: ({ db }, { changedFromId, episodeId, world, ...text }) => {
      const episode = episodeId ? mustFindEpisode(db, episodeId) : undefined;
      const storyWorld = episode && mustFindStory(db, episode.storyId).world;
      const before = changedFromId ? mustFindPlace(db, changedFromId) : undefined;
      const own = worldOfNew(db, world, storyWorld, before?.world);
      checkName(db, text.name);
      const place = insertPlace(db, {
        ...text,
        changedFromId: changedFromId ?? null,
        world: own,
      });
      if (episode) {
        addToPlaces(db, episode, place.id);
      }
      return describePlace(db, place);
    },
  }),
  "places.delete": defineCommand({
    description:
      "Delete a place from the library for good. This cannot be undone. The picture file is kept. A place that is in the script of an episode, or that another place changed from, cannot be deleted.",
    effect: "delete",
    input: z.object({ id: placeIdSchema }),
    run: ({ db }, { id }) => {
      if (isPlaceInScript(db, id)) {
        throw new Error(
          "This place is in the script of an episode. Take it out of the script first",
        );
      }
      const [changed] = listChangedPlaces(db, id);
      if (changed) {
        throw new Error(`"${changed.name}" changed from this place. Delete that one first`);
      }
      deletePlace(db, id);
    },
  }),
  "places.list": defineCommand({
    description:
      "List the places of the library, or of one episode, with the projects that use them. changedFrom is the name of the place that a changed one shows afterwards. A picture without approvedAt still waits for the user. isOutdated means that it was drawn from an older picture of the place before. waitingFor says why it cannot be drawn yet.",
    effect: "read",
    input: z.object({ episodeId: episodeIdSchema.optional() }),
    run: ({ db }, { episodeId }) =>
      (episodeId ? listEpisodePlaces(db, episodeId) : listPlaces(db)).map((place) =>
        describePlace(db, place),
      ),
  }),
  "places.update": defineCommand({
    description:
      "Change the name and description of a place, also in the scripts that use it. A new description withdraws the user's approval of its picture and of those that changed from it. An episode keeps the picture that its shots were drawn from.",
    effect: "write",
    input: z.object({ ...TEXT, id: placeIdSchema }),
    run: ({ db }, { id, ...text }) => {
      const { description } = mustFindPlace(db, id);
      checkName(db, text.name, id);
      if (description !== text.description) {
        withdrawPlace(db, id);
      }
      updatePlace(db, id, text);
      return describePlace(db, { id });
    },
  }),
};
