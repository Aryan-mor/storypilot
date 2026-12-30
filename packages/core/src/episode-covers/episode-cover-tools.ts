import { readFile } from "node:fs/promises";
import { z } from "zod";
import { setCoverTexts } from "@packages/db/episode-covers/query";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { LANGUAGES } from "@packages/db/episodes/languages";
import { toPictureFile } from "@packages/services/picture-file";
import { defineTool } from "../tool-command";
import {
  MAX_COVER_EPISODE_LABEL_LENGTH,
  MAX_COVER_HOOK_LENGTH,
  MAX_COVER_TITLE_LENGTH,
} from "./cover-limits";
import { chooseCoverBackground, startCoverBackground } from "./cover-pictures";
import { renderCoverIfPossible } from "./cover-render";

const languageSchema = z.enum(LANGUAGES);

export const EPISODE_COVER_TOOLS = {
  "episodeCovers.generateBackground": defineTool({
    description:
      "Ask the chosen picture service for a new background for an episode's cover, in one language, built from the story's approved character and place pictures. Starts a job; episodeCovers.get reports when it is done or failed. Fails with a clear message when a picture is already being drawn.",
    effect: "write",
    input: z.object({ episodeId: episodeIdSchema, language: languageSchema }),
    run: (context, { episodeId, language }) => startCoverBackground(context, episodeId, language),
  }),
  "episodeCovers.setTexts": defineTool({
    description:
      "Change the title, the episode label or the hook of an episode's cover, in one language. Leaving one out keeps it; sending an empty text clears it back to its default. Re-renders the finished cover and withdraws its approval.",
    effect: "write",
    input: z.object({
      episodeId: episodeIdSchema,
      episodeLabel: z.string().trim().max(MAX_COVER_EPISODE_LABEL_LENGTH).optional(),
      hook: z.string().trim().max(MAX_COVER_HOOK_LENGTH).optional(),
      language: languageSchema,
      title: z.string().trim().max(MAX_COVER_TITLE_LENGTH).optional(),
    }),
    run: async (context, { episodeId, language, ...texts }): Promise<{ ok: true }> => {
      setCoverTexts(context.db, episodeId, language, texts);
      await renderCoverIfPossible(context, episodeId, language);
      return { ok: true };
    },
  }),
  "episodeCovers.uploadBackground": defineTool({
    description:
      "Use a picture file already on this computer as the background of an episode's cover, in one language. Takes a local file path; must be a PNG, JPEG or WebP under 30 MB.",
    effect: "write",
    input: z.object({
      episodeId: episodeIdSchema,
      language: languageSchema,
      path: z.string().min(1),
    }),
    run: async (context, { episodeId, language, path }) => {
      const file = toPictureFile(new Uint8Array(await readFile(path)));
      return chooseCoverBackground(context, episodeId, language, file);
    },
  }),
};
