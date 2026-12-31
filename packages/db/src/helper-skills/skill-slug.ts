import { z } from "zod";

export const MAX_SKILL_SLUG_LENGTH = 60;

/** The stable name of a skill, built-in or the user's: lower case words joined by dashes. */
export const skillSlugSchema = z
  .string()
  .trim()
  .min(3, "Use at least 3 characters for the slug")
  .max(MAX_SKILL_SLUG_LENGTH, `Use at most ${String(MAX_SKILL_SLUG_LENGTH)} characters`)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lower case letters, digits and single dashes")
  .brand<"SkillSlug">();
export type SkillSlug = z.infer<typeof skillSlugSchema>;
