import { z } from "zod";
import type { Problem } from "@packages/core/problem";
import { MAX_IDEA_LENGTH, MAX_NOTES_LENGTH } from "@packages/core/scripts/script-limits";
import { scriptIdSchema } from "@packages/db/scripts/script-id";
import { LANGUAGES } from "@packages/db/stories/languages";
import { storyIdSchema } from "@packages/db/stories/story-id";

export const scriptWishSchema = z.object({
  idea: z.string().trim().min(1, "Describe what happens in the story").max(MAX_IDEA_LENGTH),
  language: z.enum(LANGUAGES),
  storyId: storyIdSchema,
});
export type ScriptWish = z.input<typeof scriptWishSchema>;

export const scriptChangeSchema = z.object({
  notes: z.string().trim().min(1, "Describe what should change").max(MAX_NOTES_LENGTH),
  storyId: storyIdSchema,
});
export type ScriptChange = z.input<typeof scriptChangeSchema>;

export const scriptApprovalSchema = z.object({
  /** The version that the user read. */
  scriptId: scriptIdSchema,
  storyId: storyIdSchema,
});
export type ScriptApproval = z.input<typeof scriptApprovalSchema>;

/** What only the user can do. Reading and writing a script are commands. */
export interface ScriptsApi {
  approve: (input: ScriptApproval) => Promise<Problem | { ok: true }>;
  /** Has Gemini change the script. */
  change: (input: ScriptChange) => Promise<Problem | { ok: true }>;
  /** Has Gemini write a new script. */
  start: (input: ScriptWish) => Promise<Problem | { ok: true }>;
}
