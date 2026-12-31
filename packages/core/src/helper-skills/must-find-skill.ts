import type { Database } from "@packages/db/database";
import type { SkillSlug } from "@packages/db/helper-skills/skill-slug";
import type { StoryId } from "@packages/db/stories/story-id";
import { findSkill } from "./skill-library";
import type { HelperSkill } from "./skill-types";

export const SKILL_GONE = "This skill no longer exists";

export const BUILT_IN_FIXED =
  "A built-in skill cannot be changed or deleted. Switch it off with helperSkills_setEnabled instead";

export const mustFindSkill = (db: Database, slug: SkillSlug, storyId?: StoryId): HelperSkill => {
  const skill = findSkill(db, slug, storyId);
  if (!skill) {
    throw new Error(SKILL_GONE);
  }
  return skill;
};

/** For a skill that the user wrote. A built-in skill is read only. */
export const mustBeUserSkill = (db: Database, slug: SkillSlug): HelperSkill => {
  const skill = mustFindSkill(db, slug);
  if (skill.source === "builtin") {
    throw new Error(BUILT_IN_FIXED);
  }
  return skill;
};
