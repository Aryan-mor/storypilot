import { z } from "zod";
import { characterIdSchema } from "@packages/db/characters/character-id";
import type { Database } from "@packages/db/database";
import { episodeIdSchema, type EpisodeId } from "@packages/db/episodes/episode-id";
import { LANGUAGES } from "@packages/db/episodes/languages";
import { findScript } from "@packages/db/scripts/query";
import { defineCommand } from "../define-command";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { readCast } from "./cast";
import { keepScript } from "./keep-script";
import { resolveLooks } from "./known-looks";
import { readKnownPlaces, resolvePlaces } from "./known-places";
import { MAX_IDEA_LENGTH, TEXT_LENGTHS } from "./script-limits";
import { createScriptSchema } from "./script-schema";

const scriptSchema = createScriptSchema({
  character: characterIdSchema.describe("The id of a character of this episode"),
  person: z.object({
    id: characterIdSchema.describe("The id of a character of this episode"),
    look: z
      .string()
      .trim()
      .max(TEXT_LENGTHS.lookName)
      .nullable()
      .default(null)
      .describe("The name of a look of the character, or null for the first one"),
  }),
  speaker: characterIdSchema
    .nullable()
    .describe("The id of a character of this episode, or null for the narrator"),
});

const readScript = (db: Database, episodeId: EpisodeId) => {
  const { idea, language } = mustFindEpisode(db, episodeId);
  return { idea, language, script: findScript(db, episodeId) ?? null };
};

export const SCRIPT_COMMANDS = {
  "scripts.get": defineCommand({
    description:
      "Read the script of an episode: its places, looks, scenes, shots and spoken lines, with the idea and the language. looks lists those besides the first one of each character. A place without placeId or a look without lookId is new and enters the library when the user approves the script. A script without approvedAt still waits for the user.",
    effect: "read",
    input: z.object({ episodeId: episodeIdSchema }),
    run: ({ db }, { episodeId }) => readScript(db, episodeId),
  }),
  "scripts.save": defineCommand({
    description:
      "Write the script of an episode. It replaces the whole script, gives every part a new id and withdraws the user's approval, so the user has to read and approve it in the app. Use the places of the episode and the looks of its characters by name, and list only new ones in places and looks. A shot whose picture would be drawn from the same words keeps its picture.",
    // The old version is gone for good.
    effect: "delete",
    input: z.object({
      idea: z.string().trim().min(1).max(MAX_IDEA_LENGTH).describe("What happens in the episode"),
      language: z.enum(LANGUAGES).describe("The language of the spoken lines"),
      script: scriptSchema,
      episodeId: episodeIdSchema,
    }),
    run: ({ db }, { idea, language, script, episodeId }) => {
      const resolved = resolveLooks(
        readCast(db, episodeId),
        resolvePlaces(readKnownPlaces(db, episodeId), script),
      );
      keepScript(db, episodeId, { idea, language }, resolved);
      return readScript(db, episodeId);
    },
  }),
};
