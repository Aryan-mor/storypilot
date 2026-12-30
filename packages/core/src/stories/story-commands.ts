import { z } from "zod";
import { LANGUAGES } from "@packages/db/episodes/languages";
import { insertEpisode, listEpisodes } from "@packages/db/episodes/query";
import { projectIdSchema } from "@packages/db/projects/project-id";
import { findProject } from "@packages/db/projects/query";
import { listCovers } from "@packages/db/stories/covers";
import { followTextsOf, setFollowText } from "@packages/db/stories/follow-query";
import { deleteStory, insertStory, listStories, renameStory } from "@packages/db/stories/query";
import { storyIdSchema } from "@packages/db/stories/story-id";
import { worldIdSchema } from "@packages/db/worlds/world-id";
import { defineCommand } from "../define-command";
import { nameSchema } from "../name-schema";
import { PROJECT_GONE, STORY_GONE } from "../problem";
import { mustHaveNoPendingPost } from "../publish/delete-guard";
import { TEXT_LENGTHS } from "../scripts/script-limits";
import { mustFindWorld } from "../worlds/must-find-world";
import { mustFindStory } from "./must-find-story";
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
  "stories.getFollowTexts": defineCommand({
    description:
      "Read the follow invite of a story in Persian and English. A language with no saved text uses the default of that language. The invite is spoken and shown after the closing teaser of a to_be_continued episode.",
    effect: "read",
    input: z.object({ storyId: storyIdSchema }),
    run: ({ db }, { storyId }) => {
      mustFindStory(db, storyId);
      return followTextsOf(db, storyId);
    },
  }),
  "stories.setFollowText": defineCommand({
    description:
      "Set the follow invite of a story in one language. Pictures, scripts and recordings stay. A later to_be_continued video uses the new text, so an old recording of the closing line becomes outdated.",
    effect: "write",
    input: z.object({
      language: z.enum(LANGUAGES),
      storyId: storyIdSchema,
      text: z.string().trim().min(1).max(TEXT_LENGTHS.follow),
    }),
    run: ({ db }, { language, storyId, text }) => {
      mustFindStory(db, storyId);
      return setFollowText(db, storyId, language, text);
    },
  }),
};
