import { z } from "zod";
import type { Problem } from "@packages/core/problem";
import { MAX_IDEA_LENGTH, MAX_NOTES_LENGTH } from "@packages/core/scripts/script-limits";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { languageSchema } from "@packages/db/episodes/languages";
import { EPISODE_ENDINGS } from "@packages/db/scripts/endings";
import { scriptIdSchema } from "@packages/db/scripts/script-id";

export const scriptWishSchema = z.object({
  ending: z.enum(EPISODE_ENDINGS).default("question"),
  episodeId: episodeIdSchema,
  idea: z.string().trim().min(1, "Describe what happens in the episode").max(MAX_IDEA_LENGTH),
  language: languageSchema.optional(),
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

export const versionApprovalSchema = z.object({
  episodeId: episodeIdSchema,
  language: languageSchema,
});
export type VersionApproval = z.input<typeof versionApprovalSchema>;

export const versionRewriteSchema = z.object({
  episodeId: episodeIdSchema,
  language: languageSchema,
  notes: z.string().trim().max(MAX_NOTES_LENGTH).optional(),
});
export type VersionRewrite = z.input<typeof versionRewriteSchema>;

/** What only the user can do. Reading and writing a script are commands. */
export interface ScriptsApi {
  approve: (input: ScriptApproval) => Promise<Problem | { ok: true }>;
  approveVersion: (input: VersionApproval) => Promise<Problem | { ok: true }>;
  /** Has the chat change the script. */
  change: (input: ScriptChange) => Promise<Problem | { ok: true }>;
  /** Has the chat write colloquial lines in the other language. */
  rewriteVersion: (input: VersionRewrite) => Promise<Problem | { ok: true }>;
  /** Has the chat write a new script. */
  start: (input: ScriptWish) => Promise<Problem | { ok: true }>;
}
