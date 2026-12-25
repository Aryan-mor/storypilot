import { z } from "zod";
import { characterIdSchema } from "@packages/db/characters/character-id";
import type { Database } from "@packages/db/database";
import { findScript } from "@packages/db/scripts/query";
import { LANGUAGES } from "@packages/db/stories/languages";
import { storyIdSchema, type StoryId } from "@packages/db/stories/story-id";
import { defineCommand } from "../define-command";
import { mustFindStory } from "../stories/must-find-story";
import { keepScript } from "./keep-script";
import { MAX_IDEA_LENGTH } from "./script-limits";
import { createScriptSchema } from "./script-schema";

const scriptSchema = createScriptSchema({
  character: characterIdSchema.describe("The id of a character of this story"),
  speaker: characterIdSchema
    .nullable()
    .describe("The id of a character of this story, or null for the narrator"),
});

const readScript = (db: Database, storyId: StoryId) => {
  const { idea, language } = mustFindStory(db, storyId);
  return { idea, language, script: findScript(db, storyId) ?? null };
};

export const SCRIPT_COMMANDS = {
  "scripts.get": defineCommand({
    description:
      "Read the script of a story: its places, scenes, shots and spoken lines, with the idea and the language. A script without approvedAt still waits for the user.",
    effect: "read",
    input: z.object({ storyId: storyIdSchema }),
    run: ({ db }, { storyId }) => readScript(db, storyId),
  }),
  "scripts.save": defineCommand({
    description:
      "Write the script of a story. It replaces the whole script, gives every part a new id and withdraws the user's approval, so the user has to read and approve it in the app. A place or shot whose picture would be drawn from the same words keeps its picture.",
    // The old version is gone for good.
    effect: "delete",
    input: z.object({
      idea: z.string().trim().min(1).max(MAX_IDEA_LENGTH).describe("What happens in the story"),
      language: z.enum(LANGUAGES).describe("The language of the spoken lines"),
      script: scriptSchema,
      storyId: storyIdSchema,
    }),
    run: ({ db }, { idea, language, script, storyId }) => {
      keepScript(db, storyId, { idea, language }, script);
      return readScript(db, storyId);
    },
  }),
};
