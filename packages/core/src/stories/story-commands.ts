import { z } from "zod";
import {
  DEFAULT_ORIGINAL_LANGUAGE,
  DEFAULT_STORY_LANGUAGES,
  languageSchema,
  type Language,
} from "@packages/db/episodes/languages";
import { insertEpisode, listEpisodes } from "@packages/db/episodes/query";
import { projectIdSchema } from "@packages/db/projects/project-id";
import { findProject } from "@packages/db/projects/query";
import { listScriptVersions, markVersionForReview } from "@packages/db/scripts/version-query";
import { listCovers } from "@packages/db/stories/covers";
import {
  deleteStory,
  insertStory,
  listStories,
  renameStory,
  setStoryLanguages,
} from "@packages/db/stories/query";
import { storyIdSchema } from "@packages/db/stories/story-id";
import { worldIdSchema } from "@packages/db/worlds/world-id";
import { defineCommand } from "../define-command";
import { nameSchema } from "../name-schema";
import { PROJECT_GONE, STORY_GONE } from "../problem";
import { mustHaveNoPendingPost } from "../publish/delete-guard";
import { mustFindWorld } from "../worlds/must-find-world";
import { mustFindStory } from "./must-find-story";
import { languageIsUsed, storyHasScript } from "./story-languages";
import { MAX_STORY_TITLE_LENGTH } from "./story-limits";

const titleSchema = nameSchema("Give the story a title", MAX_STORY_TITLE_LENGTH);

const languagesSchema = z
  .array(languageSchema)
  .min(1)
  .describe("Languages of the story, original first. Always includes the original");

const orderedLanguages = (original: Language, languages: readonly Language[]): Language[] => {
  const unique = [...new Set(languages)];
  if (!unique.includes(original)) {
    unique.unshift(original);
  }
  return [original, ...unique.filter((language) => language !== original)];
};

const markOtherVersionsForReview = (
  db: Parameters<typeof listEpisodes>[0],
  storyId: Parameters<typeof listEpisodes>[1],
): void => {
  for (const episode of listEpisodes(db, storyId)) {
    for (const version of listScriptVersions(db, episode.id)) {
      markVersionForReview(db, episode.id, version.language, {
        hook: version.hook,
        lines: version.lines,
        options: version.options,
        question: version.question,
      });
    }
  }
};

export const STORY_COMMANDS = {
  "stories.create": defineCommand({
    description:
      "Create a story, which is a series, in a project. It starts with its first episode. Its world decides how it is drawn and cannot be changed later. originalLanguage is the language of the scripts. languages always includes that original. Left out, the original is English and the languages are English and Persian.",
    effect: "write",
    input: z.object({
      languages: languagesSchema.optional(),
      originalLanguage: languageSchema
        .optional()
        .describe("Language of the scripts. Left out, English"),
      projectId: projectIdSchema,
      title: titleSchema,
      world: worldIdSchema.optional().describe("From worlds.list. Left out, it is real"),
    }),
    run: ({ db }, { languages, originalLanguage, projectId, title, world }) => {
      if (world) {
        mustFindWorld(db, world);
      }
      if (!findProject(db, projectId)) {
        throw new Error(PROJECT_GONE);
      }
      const original = originalLanguage ?? DEFAULT_ORIGINAL_LANGUAGE;
      const story = insertStory(db, projectId, title, world, {
        languages: orderedLanguages(original, languages ?? DEFAULT_STORY_LANGUAGES),
        originalLanguage: original,
      });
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
      "List the stories of one project, or of all projects, newest first. episodeCount is how many episodes a story has. cover is the file name of one of its drawn pictures, or null. originalLanguage is the language of the scripts. languages are the languages of the story, original first. originalLanguage is null only for an old story whose episodes disagree on it: choose it with stories_setLanguages.",
    effect: "read",
    input: z.object({ projectId: projectIdSchema.optional() }),
    run: ({ db }, { projectId }) => {
      const covers = listCovers(db).stories;
      return listStories(db, projectId).map((story) => ({
        ...story,
        cover: covers.get(story.id) ?? null,
        episodeCount: listEpisodes(db, story.id).length,
        hasScript: storyHasScript(db, story.id),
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
  "stories.setLanguages": defineCommand({
    description:
      "Change the languages of a story. languages always includes the original. A language can be removed only when nothing has been made in it. The original cannot change once an episode has a script, except when it is still null. Changing the original marks every other language for review.",
    effect: "write",
    input: z.object({
      id: storyIdSchema,
      languages: languagesSchema,
      originalLanguage: languageSchema,
    }),
    run: ({ db }, { id, languages, originalLanguage }) => {
      const story = mustFindStory(db, id);
      const next = orderedLanguages(originalLanguage, languages);
      // An old story whose episodes disagree has no original yet, so choosing one is allowed.
      if (
        story.originalLanguage !== null &&
        originalLanguage !== story.originalLanguage &&
        storyHasScript(db, id)
      ) {
        throw new Error("The original language cannot change once an episode has a script");
      }
      for (const language of story.languages) {
        if (!next.includes(language) && languageIsUsed(db, id, language)) {
          throw new Error("A language that already has work cannot be removed");
        }
      }
      const saved = setStoryLanguages(db, id, {
        languages: next,
        originalLanguage,
      });
      if (!saved) {
        throw new Error(STORY_GONE);
      }
      if (story.originalLanguage !== null && originalLanguage !== story.originalLanguage) {
        markOtherVersionsForReview(db, id);
      }
      return saved;
    },
  }),
};
