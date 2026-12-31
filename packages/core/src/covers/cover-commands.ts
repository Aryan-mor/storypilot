import { z } from "zod";
import { listEpisodeCovers, saveEpisodeCover } from "@packages/db/covers/query";
import type { EpisodeCover } from "@packages/db/covers/table";
import type { Database } from "@packages/db/database";
import { episodeIdSchema, type EpisodeId } from "@packages/db/episodes/episode-id";
import { languageSchema } from "@packages/db/episodes/languages";
import { defineCommand } from "../define-command";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { TEXT_LENGTHS } from "../scripts/script-limits";
import {
  mustEpisodeLanguage,
  mustOriginalLanguage,
  storyOfEpisode,
} from "../stories/story-languages";
import { COVER_TEMPLATE } from "./cover-template";

const { badge, headline } = COVER_TEMPLATE;

const wordsOf = (text: string): number => text.split(/\s+/).filter(Boolean).length;

const headlineSchema = z
  .string()
  .trim()
  .max(TEXT_LENGTHS.hook)
  .refine(
    (text) => wordsOf(text) >= headline.minWords && wordsOf(text) <= headline.maxWords,
    `Use ${String(headline.minWords)} to ${String(headline.maxWords)} words for the headline`,
  );

const readCovers = (db: Database, episodeId: EpisodeId) => {
  const { number } = mustFindEpisode(db, episodeId);
  const story = storyOfEpisode(db, episodeId);
  const covers = listEpisodeCovers(db, episodeId);
  const saved = new Set(covers.map(({ language }) => language));
  return {
    covers: covers.map(({ badge: mark, headline: text, imagePrompt, language }) => ({
      badge: mark,
      headline: text,
      imagePrompt,
      language,
    })),
    defaultBadge: defaultBadge(number),
    missingLanguages: story.languages.filter((language) => !saved.has(language)),
    template: COVER_TEMPLATE,
  };
};

const defaultBadge = (number: number): string => `Ep ${String(number)}`;

export const COVER_COMMANDS = {
  "covers.get": defineCommand({
    description:
      "Read the cover plan of an episode: for each language of its story, the headline, the badge and the one image prompt, saved with covers_save. missingLanguages are those without a plan. template is the same for every cover of the series: a 9:16 canvas of 1080x1920 whose key content stays in the centred 1080x1080 safe zone, with the place, font and colour of the headline and the badge. The app does not draw the finished cover picture yet: use the plan to make the picture with the chosen picture service. Load the enabled cover skills with helperSkills_list first.",
    effect: "read",
    input: z.object({ episodeId: episodeIdSchema }),
    run: ({ db }, { episodeId }) => readCovers(db, episodeId),
  }),
  "covers.save": defineCommand({
    description:
      "Save the cover plan of an episode in one language of its story: a headline of 3 to 6 words in that language, the image prompt, and the badge (left out, 'Ep N' from the number of the episode). Write the image prompt for one face with a strong emotion and no text in the picture. Saving again replaces the plan of that language. Follow the cover skill (helperSkills_list with category cover).",
    effect: "write",
    input: z.object({
      badge: z.string().trim().min(1).max(badge.maxLength).optional(),
      episodeId: episodeIdSchema,
      headline: headlineSchema,
      imagePrompt: z.string().trim().min(1).max(TEXT_LENGTHS.picture),
      language: languageSchema
        .optional()
        .describe("A language of the story. Left out, its original language"),
    }),
    run: ({ db }, { badge: mark, episodeId, headline: text, imagePrompt, language }) => {
      const { number } = mustFindEpisode(db, episodeId);
      const wanted = language ?? mustOriginalLanguage(storyOfEpisode(db, episodeId));
      mustEpisodeLanguage(db, episodeId, wanted);
      const cover: EpisodeCover = {
        badge: mark ?? defaultBadge(number),
        episodeId,
        headline: text,
        imagePrompt,
        language: wanted,
      };
      saveEpisodeCover(db, cover);
      return readCovers(db, episodeId);
    },
  }),
};
