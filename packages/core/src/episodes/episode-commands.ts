import { z } from "zod";
import { characterIdSchema } from "@packages/db/characters/character-id";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { deleteEpisode, insertEpisode, listEpisodes } from "@packages/db/episodes/query";
import { placeIdSchema } from "@packages/db/places/place-id";
import { listCovers } from "@packages/db/stories/covers";
import { storyIdSchema } from "@packages/db/stories/story-id";
import { defineCommand } from "../define-command";
import { mustHaveNoPendingPost } from "../publish/delete-guard";
import { mustFindStory } from "../stories/must-find-story";
import { changeCast } from "./choose-cast";
import { changePlaces } from "./choose-places";
import { mustFindEpisode } from "./must-find-episode";

export const EPISODE_COMMANDS = {
  "episodes.chooseCharacters": defineCommand({
    description:
      "Replace which characters of the library an episode uses. Only these can appear in its script, so choose no more than it needs. A character that is in its script has to stay. The project of the episode uses new ones too.",
    effect: "write",
    input: z.object({ characterIds: z.array(characterIdSchema), id: episodeIdSchema }),
    run: ({ db }, { characterIds, id }) => {
      changeCast(db, mustFindEpisode(db, id), characterIds);
    },
  }),
  "episodes.choosePlaces": defineCommand({
    description:
      "Replace which places of the library an episode uses. Its script can use these and can add new ones, so choose no more than it needs. A place that is in its script has to stay. The project of the episode uses new ones too.",
    effect: "write",
    input: z.object({ id: episodeIdSchema, placeIds: z.array(placeIdSchema) }),
    run: ({ db }, { id, placeIds }) => {
      changePlaces(db, mustFindEpisode(db, id), placeIds);
    },
  }),
  "episodes.create": defineCommand({
    description:
      "Add an episode after the last one of a story. It starts without a script and with the characters and places of the last one.",
    effect: "write",
    input: z.object({ storyId: storyIdSchema }),
    run: ({ db }, { storyId }) => {
      mustFindStory(db, storyId);
      return insertEpisode(db, storyId);
    },
  }),
  "episodes.delete": defineCommand({
    description:
      "Delete an episode with its script for good. This cannot be undone. An episode with a post that still waits cannot be deleted. The other episodes keep their numbers. The characters and places stay in the library, and the picture files are kept.",
    effect: "delete",
    input: z.object({ id: episodeIdSchema }),
    run: ({ db }, { id }) => {
      mustHaveNoPendingPost(db, [id]);
      deleteEpisode(db, id);
    },
  }),
  "episodes.list": defineCommand({
    description:
      "List the episodes of a story in order, with the idea and the language of each. cover is the file name of one of the drawn pictures of an episode, or null.",
    effect: "read",
    input: z.object({ storyId: storyIdSchema }),
    run: ({ db }, { storyId }) => {
      const covers = listCovers(db).episodes;
      return listEpisodes(db, storyId).map((episode) => ({
        ...episode,
        cover: covers.get(episode.id) ?? null,
      }));
    },
  }),
};
