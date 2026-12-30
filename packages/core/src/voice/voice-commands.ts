import { z } from "zod";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { languageSchema } from "@packages/db/episodes/languages";
import { chooseNarratorVoice, findNarratorVoice } from "@packages/db/voices/query";
import { MAX_VOICE_LENGTH } from "../characters/character-limits";
import { defineCommand } from "../define-command";
import { nameSchema } from "../name-schema";
import { mustEpisodeLanguage, mustKnownLanguageInUse } from "../stories/story-languages";
import { listVoiceParts } from "./voice-parts";

export const VOICE_COMMANDS = {
  "voice.chooseNarrator": defineCommand({
    description:
      "Choose the narrator voice of an extra language, by the name that the user's voice service gives it. The source language keeps the voice chosen under Connections. Recording of that extra language stays blocked until this voice is chosen.",
    effect: "write",
    input: z.object({
      language: languageSchema,
      voice: nameSchema("Enter a voice", MAX_VOICE_LENGTH),
    }),
    run: ({ db }, { language, voice }) => {
      mustKnownLanguageInUse(db, language);
      chooseNarratorVoice(db, language, voice);
      return { language, voice };
    },
  }),
  "voice.get": defineCommand({
    description:
      "Read the spoken parts of an episode in order: the lines of its script that are recorded together, and last the part where the narrator reads the end card. Without language, the source language of the episode. Each line has a style, which is how it is spoken; when the video is made, whisper, hushed, quiet or soft lines stay a little quieter than the others. Each part comes with the voice of each speaker. A line without a name is the narrator, who has the voice that the user chose for the app, or the extra-language narrator voice. waitingFor says why a part cannot be recorded yet. A recording without approvedAt still waits for the user. The parts are recorded and approved in the app, or with voice_record and voice_approve.",
    effect: "read",
    input: z.object({ episodeId: episodeIdSchema, language: languageSchema.optional() }),
    run: ({ db }, { episodeId, language }) => {
      if (language) {
        mustEpisodeLanguage(db, episodeId, language);
      }
      return listVoiceParts(db, episodeId, language);
    },
  }),
  "voice.getNarrator": defineCommand({
    description:
      "Read the narrator voice of an extra language. null when none is chosen yet. The source language uses the voice under Connections.",
    effect: "read",
    input: z.object({ language: languageSchema }),
    run: ({ db }, { language }) => {
      mustKnownLanguageInUse(db, language);
      return findNarratorVoice(db, language) ?? null;
    },
  }),
};
