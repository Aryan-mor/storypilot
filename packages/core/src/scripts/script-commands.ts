import { z } from "zod";
import { characterIdSchema } from "@packages/db/characters/character-id";
import type { Database } from "@packages/db/database";
import { episodeIdSchema, type EpisodeId } from "@packages/db/episodes/episode-id";
import { LANGUAGES } from "@packages/db/episodes/languages";
import { findScript } from "@packages/db/scripts/query";
import { defineCommand } from "../define-command";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { keepScript } from "./keep-script";
import { readKnownPlaces, resolvePlaces } from "./known-places";
import { MAX_IDEA_LENGTH } from "./script-limits";
import { createScriptSchema } from "./script-schema";

const scriptSchema = createScriptSchema({
  character: characterIdSchema.describe("The id of a character of this episode"),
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
      "Read the script of an episode: its places, scenes, shots and spoken lines, with the idea and the language. A place without placeId is new and enters the library when the user approves the script. A script without approvedAt still waits for the user.",
    effect: "read",
    input: z.object({ episodeId: episodeIdSchema }),
    run: ({ db }, { episodeId }) => readScript(db, episodeId),
  }),
  "scripts.save": defineCommand({
    description:
      "Write the script of an episode. It replaces the whole script, gives every part a new id and withdraws the user's approval, so the user has to read and approve it in the app. Use the places of the episode by name and list only new ones in places. A shot whose picture would be drawn from the same words keeps its picture.",
    // The old version is gone for good.
    effect: "delete",
    input: z.object({
      idea: z.string().trim().min(1).max(MAX_IDEA_LENGTH).describe("What happens in the episode"),
      language: z.enum(LANGUAGES).describe("The language of the spoken lines"),
      script: scriptSchema,
      episodeId: episodeIdSchema,
    }),
    run: ({ db }, { idea, language, script, episodeId }) => {
      const resolved = resolvePlaces(readKnownPlaces(db, episodeId), script);
      keepScript(db, episodeId, { idea, language }, resolved);
      return readScript(db, episodeId);
    },
  }),
};
