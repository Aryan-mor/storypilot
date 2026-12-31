/** What a helper skill is about. The prompts, the checks and the agents pick skills by it. */
export const HELPER_SKILL_CATEGORIES = [
  "script",
  "hook",
  "cover",
  "wardrobe",
  "sequence",
  "image-provider",
  "voice",
  "subtitles",
] as const;

export type HelperSkillCategory = (typeof HELPER_SKILL_CATEGORIES)[number];
