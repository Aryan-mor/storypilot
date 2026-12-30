import { z } from "zod";
import { rewriteVersion } from "@packages/core/scripts/rewrite-version";
import { MAX_IDEA_LENGTH, MAX_NOTES_LENGTH } from "@packages/core/scripts/script-limits";
import {
  approveEpisodeScript,
  approveEpisodeVersion,
  changeScript,
  startScript,
} from "@packages/core/scripts/write-script";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { languageSchema } from "@packages/db/episodes/languages";
import { EPISODE_ENDINGS } from "@packages/db/scripts/endings";
import { scriptIdSchema } from "@packages/db/scripts/script-id";
import { defineTool } from "../define-tool";
import { APPROVE, READ, SPEND, STOP } from "../hints";
import { APPROVES, SPENDS } from "../notes";
import { started } from "../tool-result";

const WRITING =
  "The app's AI writes it, and only one thing is written at a time. Returns at once. Watch it with writing_status.";

const notes = z.string().trim().max(MAX_NOTES_LENGTH);

export const SCRIPT_TOOLS = [
  defineTool({
    annotations: SPEND,
    description: `Have a new script written for an episode, from an idea. Choose the characters of the episode first. It replaces the whole script and withdraws its approval. To write it yourself instead, use scripts_save. ${WRITING} ${SPENDS}`,
    input: z.object({
      ending: z.enum(EPISODE_ENDINGS).default("question"),
      episodeId: episodeIdSchema,
      idea: z.string().trim().min(1, "Describe what happens in the episode").max(MAX_IDEA_LENGTH),
      language: languageSchema
        .optional()
        .describe("The language of the spoken lines. Left out, the original language of the story"),
    }),
    name: "scripts_write",
    run: (app, { episodeId, ...wish }) =>
      started(startScript(app, episodeId, wish), "writing_status"),
  }),
  defineTool({
    annotations: SPEND,
    description: `Have the saved script of an episode changed as your notes say. The new script waits for approval again. ${WRITING} ${SPENDS}`,
    input: z.object({
      episodeId: episodeIdSchema,
      notes: notes.min(1, "Describe what should change"),
    }),
    name: "scripts_change",
    run: (app, { episodeId, notes: wish }) =>
      started(changeScript(app, episodeId, wish), "writing_status"),
  }),
  defineTool({
    annotations: SPEND,
    description: `Have the spoken lines of an episode written in another language of its story. The script must be approved first. The lines wait for approval. To write them yourself instead, use scripts_saveVersion. ${WRITING} ${SPENDS}`,
    input: z.object({
      episodeId: episodeIdSchema,
      language: languageSchema.describe("The language to write the lines in, from stories_list"),
      notes: notes.optional(),
    }),
    name: "scripts_rewriteVersion",
    run: (app, { episodeId, language, notes: wish }) =>
      started(rewriteVersion(app, episodeId, language, wish), "writing_status"),
  }),
  defineTool({
    annotations: READ,
    description:
      "Read what the app's AI is writing: a script, the movements of its shots, or the text under a video. working, done, failed (with the problem) or idle. isWarning means that Gemini showed a warning, which holds back Gemini only and which only the user can lift, on tabgate's own page.",
    input: z.object({}),
    name: "writing_status",
    run: ({ chat }) => chat.state(),
  }),
  defineTool({
    annotations: STOP,
    description:
      "Stop what the app's AI is writing, also something that the user started. A script that was saved before its check stays.",
    input: z.object({}),
    name: "writing_stop",
    run: ({ chat }) => {
      chat.stop();
    },
  }),
  defineTool({
    annotations: APPROVE,
    description: `Approve the script of an episode, by its script.id from scripts_get. Pictures and recordings need it. New places and looks of the script then enter the library. ${APPROVES}`,
    input: z.object({
      episodeId: episodeIdSchema,
      scriptId: scriptIdSchema.describe("The id of the script that you read"),
    }),
    name: "scripts_approve",
    run: ({ chat, db }, { episodeId, scriptId }) => {
      const writing = chat.state();
      // The check of a new script replaces it, so an approval now would be lost.
      const isBeingWritten =
        writing.state === "working" &&
        writing.episodeId === episodeId &&
        writing.subject === "script";
      if (isBeingWritten) {
        throw new Error("This script is still being written. Wait for writing_status");
      }
      approveEpisodeScript(db, episodeId, scriptId);
    },
  }),
  defineTool({
    annotations: APPROVE,
    description: `Approve the spoken lines of another language of an episode. Read them with scripts_getVersion first. Recording that language needs it. ${APPROVES}`,
    input: z.object({ episodeId: episodeIdSchema, language: languageSchema }),
    name: "scripts_approveVersion",
    run: ({ db }, { episodeId, language }) => {
      approveEpisodeVersion(db, episodeId, language);
    },
  }),
];
