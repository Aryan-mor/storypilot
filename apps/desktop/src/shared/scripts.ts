import { z } from "zod";
import type { Problem } from "@packages/core/problem";
import { MAX_IDEA_LENGTH, MAX_NOTES_LENGTH } from "@packages/core/scripts/script-limits";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { LANGUAGES } from "@packages/db/episodes/languages";
import { scriptIdSchema } from "@packages/db/scripts/script-id";

export const scriptWishSchema = z.object({
  episodeId: episodeIdSchema,
  idea: z.string().trim().min(1, "Describe what happens in the episode").max(MAX_IDEA_LENGTH),
  language: z.enum(LANGUAGES),
});
export type ScriptWish = z.input<typeof scriptWishSchema>;

export const scriptChangeSchema = z.object({
  episodeId: episodeIdSchema,
  notes: z.string().trim().min(1, "Describe what should change").max(MAX_NOTES_LENGTH),
});
export type ScriptChange = z.input<typeof scriptChangeSchema>;

export const scriptApprovalSchema = z.object({
  episodeId: episodeIdSchema,
  /** The version that the user read. */
  scriptId: scriptIdSchema,
});
export type ScriptApproval = z.input<typeof scriptApprovalSchema>;

/** What only the user can do. Reading and writing a script are commands. */
export interface ScriptsApi {
  approve: (input: ScriptApproval) => Promise<Problem | { ok: true }>;
  /** Has the chat change the script. */
  change: (input: ScriptChange) => Promise<Problem | { ok: true }>;
  /** Has the chat write a new script. */
  start: (input: ScriptWish) => Promise<Problem | { ok: true }>;
}
