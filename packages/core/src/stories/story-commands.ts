import { z } from "zod";
import { LANGUAGES } from "@packages/db/episodes/languages";
import { insertEpisode, listEpisodes } from "@packages/db/episodes/query";
import { projectIdSchema } from "@packages/db/projects/project-id";
import { findProject } from "@packages/db/projects/query";
import { listCovers } from "@packages/db/stories/covers";
import { followTextsOf, setFollowText } from "@packages/db/stories/follow-query";
import {
  deleteStory,
  insertStory,
  listStories,
  renameStory,
  setStoryLength,
} from "@packages/db/stories/query";
import { storyIdSchema } from "@packages/db/stories/story-id";
import { worldIdSchema } from "@packages/db/worlds/world-id";
import { defineCommand } from "../define-command";
import { nameSchema } from "../name-schema";
import { PROJECT_GONE, STORY_GONE } from "../problem";
import { mustHaveNoPendingPost } from "../publish/delete-guard";
import { TEXT_LENGTHS } from "../scripts/script-limits";
import { mustFindWorld } from "../worlds/must-find-world";
import { mustValidLength } from "./episode-length";
import { mustFindStory } from "./must-find-story";
import { MAX_STORY_TITLE_LENGTH } from "./story-limits";

const titleSchema = nameSchema("Give the story a title", MAX_STORY_TITLE_LENGTH);
const secondsSchema = z.number().int().positive().describe("Whole seconds, at least 1");

export const STORY_COMMANDS = {
  "stories.create": defineCommand({
    description:
      "Create a story, which is a series, in a project. It starts with its first episode. Its world decides how it is drawn and cannot be changed later. Episodes start with minSeconds 60 and maxSeconds 180.",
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
  "stories.get": defineCommand({
    description:
      "Read one story: its title, world, episode length and the paths of its Flow project and Gemini chat. minSeconds is the shortest spoken length of an episode. maxSeconds is the longest finished video, including the end card.",
    effect: "read",
    input: z.object({ id: storyIdSchema }),
    run: ({ db }, { id }) => mustFindStory(db, id),
  }),
  "stories.list": defineCommand({
    description:
      "List the stories of one project, or of all projects, newest first. episodeCount is how many episodes a story has. cover is the file name of one of its drawn pictures, or null. minSeconds is the shortest spoken length of an episode. maxSeconds is the longest finished video, including the end card.",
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
  "stories.setLength": defineCommand({
    description:
      "Set how long the episodes of a story should be. minSeconds is the shortest spoken length. maxSeconds is the longest finished video, including pauses and the end card. Give one or both; the other stays as it is. Both must be whole seconds of at least 1, the minimum must be less than the maximum, and the minimum must not exceed the spoken length that still fits after those pauses and the end card. A new story starts at 60 and 180.",
    effect: "write",
    input: z
      .object({
        id: storyIdSchema,
        maxSeconds: secondsSchema.optional(),
        minSeconds: secondsSchema.optional(),
      })
      .refine(
        ({ maxSeconds, minSeconds }) => maxSeconds !== undefined || minSeconds !== undefined,
        "Give a minimum, a maximum, or both",
      ),
    run: ({ db }, { id, maxSeconds, minSeconds }) => {
      const story = mustFindStory(db, id);
      const next = {
        maxSeconds: maxSeconds ?? story.maxSeconds,
        minSeconds: minSeconds ?? story.minSeconds,
      };
      mustValidLength(next.minSeconds, next.maxSeconds);
      const saved = setStoryLength(db, id, next);
      if (!saved) {
        throw new Error(STORY_GONE);
      }
      return saved;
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
