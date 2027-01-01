import type { HelperSkillCategory } from "@packages/db/helper-skills/categories";
import type { SkillSlug } from "@packages/db/helper-skills/skill-slug";
import type { StoryId } from "@packages/db/stories/story-id";
import type { ImportCheckId } from "./import-checks/check-ids";

/** A skill that ships with the app. It cannot be changed, and a new version of the app may improve it. */
export interface BuiltInSkill {
  body: string;
  category: HelperSkillCategory;
  /** The checks of the import that follow this skill. They run only while the skill is on. */
  checks: readonly ImportCheckId[];
  description: string;
  /** False for a skill that is an explicit option: a story or the user turns it on. */
  isOnByDefault: boolean;
  name: string;
  slug: SkillSlug;
  version: number;
}

export const SKILL_SOURCES = ["builtin", "user"] as const;

/** A skill as the user and the agents see it. */
export interface HelperSkill {
  body: string;
  category: HelperSkillCategory;
  checks: readonly ImportCheckId[];
  description: string;
  /** Whether it counts for the story that was asked about, or for all stories when none was. */
  enabled: boolean;
  /** The switch of this story alone, or null when the story follows the switch for all stories. */
  enabledForStory: boolean | null;
  enabledGlobally: boolean;
  name: string;
  scope: "global" | "story";
  slug: SkillSlug;
  source: (typeof SKILL_SOURCES)[number];
  storyId: StoryId | null;
  /** Of a built-in skill. Null for the user's own. */
  version: number | null;
}
