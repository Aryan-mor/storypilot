import { z } from "zod";
import { insertEpisode, listEpisodes } from "@packages/db/episodes/query";
import { projectIdSchema } from "@packages/db/projects/project-id";
import { findProject } from "@packages/db/projects/query";
import { listCovers } from "@packages/db/stories/covers";
import { deleteStory, insertStory, listStories, renameStory } from "@packages/db/stories/query";
import { storyIdSchema } from "@packages/db/stories/story-id";
import { worldIdSchema } from "@packages/db/worlds/world-id";
import { defineCommand } from "../define-command";
import { nameSchema } from "../name-schema";
import { PROJECT_GONE, STORY_GONE } from "../problem";
import { mustHaveNoPendingPost } from "../publish/delete-guard";
import { mustFindWorld } from "../worlds/must-find-world";
import { MAX_STORY_TITLE_LENGTH } from "./story-limits";

const titleSchema = nameSchema("Give the story a title", MAX_STORY_TITLE_LENGTH);

export const STORY_COMMANDS = {
  "stories.create": defineCommand({
    description:
      "Create a story, which is a series, in a project. It starts with its first episode. Its world decides how it is drawn and cannot be changed later.",
    effect: "write",
    input: z.object({
      projectId: projectIdSchema,
      title: titleSchema,
      world: worldIdSchema.optional().describe("From worlds.list. Left out, it is real"),
    }),
    run: ({ db }, { projectId, title, world }) => {
      if (world) {
        mustFindWorld(db, world);
      }
      if (!findProject(db, projectId)) {
        throw new Error(PROJECT_GONE);
      }
      const story = insertStory(db, projectId, title, world);
      insertEpisode(db, story.id);
      return story;
    },
  }),
  "stories.delete": defineCommand({
    description:
      "Delete a story with its episodes and scripts for good. This cannot be undone. A story with a post that still waits cannot be deleted. Its characters and places stay in the library, but looks that only this story can use are deleted. Its project in Google Flow, its chat in Gemini and the picture files are kept.",
    effect: "delete",
    input: z.object({ id: storyIdSchema }),
    run: ({ db }, { id }) => {
      mustHaveNoPendingPost(
        db,
        listEpisodes(db, id).map((episode) => episode.id),
      );
      deleteStory(db, id);
    },
  }),
  "stories.list": defineCommand({
    description:
      "List the stories of one project, or of all projects, newest first. episodeCount is how many episodes a story has. cover is the file name of one of its drawn pictures, or null.",
    effect: "read",
    input: z.object({ projectId: projectIdSchema.optional() }),
    run: ({ db }, { projectId }) => {
      const covers = listCovers(db).stories;
      return listStories(db, projectId).map((story) => ({
        ...story,
        cover: covers.get(story.id) ?? null,
        episodeCount: listEpisodes(db, story.id).length,
      }));
    },
  }),
  "stories.rename": defineCommand({
    description: "Change the title of a story.",
    effect: "write",
    input: z.object({ id: storyIdSchema, title: titleSchema }),
    run: ({ db }, { id, title }) => {
      const story = renameStory(db, id, title);
      if (!story) {
        throw new Error(STORY_GONE);
      }
      return story;
    },
  }),
};
