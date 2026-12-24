import { z } from "zod";
import { projectIdSchema } from "@packages/db/projects/project-id";
import { findProject } from "@packages/db/projects/query";
import { deleteStory, insertStory, listStories, renameStory } from "@packages/db/stories/query";
import { storyIdSchema } from "@packages/db/stories/story-id";
import { defineCommand } from "../define-command";
import { nameSchema } from "../name-schema";
import { PROJECT_GONE, STORY_GONE } from "../problem";
import { MAX_STORY_TITLE_LENGTH } from "./story-limits";

const titleSchema = nameSchema("Give the story a title", MAX_STORY_TITLE_LENGTH);

export const STORY_COMMANDS = {
  "stories.create": defineCommand({
    description: "Create a story in a project.",
    effect: "write",
    input: z.object({ projectId: projectIdSchema, title: titleSchema }),
    run: ({ db }, { projectId, title }) => {
      if (!findProject(db, projectId)) {
        throw new Error(PROJECT_GONE);
      }
      return insertStory(db, projectId, title);
    },
  }),
  "stories.delete": defineCommand({
    description:
      "Delete a story with its characters and script for good. This cannot be undone. Its project in Google Flow, its chat in Gemini and the picture files are kept.",
    effect: "delete",
    input: z.object({ id: storyIdSchema }),
    run: ({ db }, { id }) => {
      deleteStory(db, id);
    },
  }),
  "stories.list": defineCommand({
    description: "List the stories of one project, or of all projects, newest first.",
    effect: "read",
    input: z.object({ projectId: projectIdSchema.optional() }),
    run: ({ db }, { projectId }) => listStories(db, projectId),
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
