import { z } from "zod";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { deleteEpisode, insertEpisode, listEpisodes } from "@packages/db/episodes/query";
import { storyIdSchema } from "@packages/db/stories/story-id";
import { defineCommand } from "../define-command";
import { mustFindStory } from "../stories/must-find-story";

export const EPISODE_COMMANDS = {
  "episodes.create": defineCommand({
    description:
      "Add an episode after the last one of a story. It starts without a script and uses the characters of the story.",
    effect: "write",
    input: z.object({ storyId: storyIdSchema }),
    run: ({ db }, { storyId }) => {
      mustFindStory(db, storyId);
      return insertEpisode(db, storyId);
    },
  }),
  "episodes.delete": defineCommand({
    description:
      "Delete an episode with its script for good. This cannot be undone. The other episodes keep their numbers. The characters of the story and the picture files are kept.",
    effect: "delete",
    input: z.object({ id: episodeIdSchema }),
    run: ({ db }, { id }) => {
      deleteEpisode(db, id);
    },
  }),
  "episodes.list": defineCommand({
    description: "List the episodes of a story in order, with the idea and the language of each.",
    effect: "read",
    input: z.object({ storyId: storyIdSchema }),
    run: ({ db }, { storyId }) => listEpisodes(db, storyId),
  }),
};
