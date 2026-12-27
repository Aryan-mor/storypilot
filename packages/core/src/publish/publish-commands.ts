import { z } from "zod";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { findEpisodeText, saveEpisodeText } from "@packages/db/posts/query";
import { defineCommand } from "../define-command";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { draftTextSchema } from "./text-schema";

export const PUBLISH_COMMANDS = {
  "publish.getText": defineCommand({
    description:
      "Read the title, caption and hashtags that stand under the video of an episode. null when nothing is written yet. coverMs is where the frame for the Instagram cover is in the video.",
    effect: "read",
    input: z.object({ episodeId: episodeIdSchema }),
    run: ({ db }, { episodeId }) => findEpisodeText(db, episodeId) ?? null,
  }),
  "publish.saveText": defineCommand({
    description:
      "Save the title (YouTube only), caption and hashtags of the video of an episode. The caption must not give away the ending, and it ends with the vote question. The user reads the text and schedules the video in the app. Posts that are scheduled keep their old text.",
    effect: "write",
    input: z.object({
      coverMs: z.number().int().nonnegative().optional(),
      episodeId: episodeIdSchema,
      text: draftTextSchema,
    }),
    run: ({ db }, { coverMs, episodeId, text }) => {
      mustFindEpisode(db, episodeId);
      saveEpisodeText(db, episodeId, coverMs === undefined ? text : { ...text, coverMs });
    },
  }),
};
