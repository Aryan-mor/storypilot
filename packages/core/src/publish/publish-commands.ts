import { z } from "zod";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { languageSchema } from "@packages/db/episodes/languages";
import { findEpisodeText, saveEpisodeText } from "@packages/db/posts/query";
import { defineCommand } from "../define-command";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { sourceLanguage } from "../scripts/spoken-script";
import { mustEpisodeLanguage } from "../stories/story-languages";
import { draftTextSchema } from "./text-schema";

const languageInput = languageSchema.optional();

export const PUBLISH_COMMANDS = {
  "publish.getText": defineCommand({
    description:
      "Read the title, caption and hashtags that stand under the video of an episode. Without language, that of the source script. null when nothing is written yet. coverMs is where the frame for the Instagram cover is in the video.",
    effect: "read",
    input: z.object({ episodeId: episodeIdSchema, language: languageInput }),
    run: ({ db }, { episodeId, language }) => {
      const wanted = language ?? sourceLanguage(db, episodeId);
      mustEpisodeLanguage(db, episodeId, wanted);
      return findEpisodeText(db, episodeId, wanted) ?? null;
    },
  }),
  "publish.saveText": defineCommand({
    description:
      "Save the title (YouTube only), caption and hashtags of the video of an episode. Without language, that of the source script. The caption must not give away the ending. When the script ends on a question, the caption ends with the vote question and does not ask for a like. Saving posts nothing: the video is scheduled by the user in the app or with publish_schedule. Posts that are scheduled keep their old text.",
    effect: "write",
    input: z.object({
      coverMs: z.number().int().nonnegative().optional(),
      episodeId: episodeIdSchema,
      language: languageInput,
      text: draftTextSchema,
    }),
    run: ({ db }, { coverMs, episodeId, language, text }) => {
      mustFindEpisode(db, episodeId);
      const wanted = language ?? sourceLanguage(db, episodeId);
      mustEpisodeLanguage(db, episodeId, wanted);
      saveEpisodeText(db, episodeId, wanted, coverMs === undefined ? text : { ...text, coverMs });
    },
  }),
};
