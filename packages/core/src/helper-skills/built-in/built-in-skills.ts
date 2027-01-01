import type { SkillSlug } from "@packages/db/helper-skills/skill-slug";
import type { BuiltInSkill } from "../skill-types";
import { CONTINUOUS_SEQUENCE_SKILL } from "./continuous-sequence";
import { COVER_SKILL } from "./cover";
import { DIALOGUE_COVERAGE_SKILL } from "./dialogue-coverage";
import { ENDING_QUESTION_SKILL } from "./ending-question";
import { GOOGLE_FLOW_SKILL } from "./google-flow";
import { HOOK_SKILL } from "./hook";
import { PACING_SKILL } from "./pacing";
import { SHOT_PROMPTS_SKILL } from "./shot-prompts";
import { VEHICLES_SKILL } from "./vehicles";
import { WARDROBE_SKILL } from "./wardrobe";
import { WRITING_SKILL } from "./writing";

/** The skills that ship with the app, in the order they are shown. */
export const BUILT_IN_SKILLS: readonly BuiltInSkill[] = [
  HOOK_SKILL,
  PACING_SKILL,
  ENDING_QUESTION_SKILL,
  COVER_SKILL,
  DIALOGUE_COVERAGE_SKILL,
  CONTINUOUS_SEQUENCE_SKILL,
  WARDROBE_SKILL,
  VEHICLES_SKILL,
  SHOT_PROMPTS_SKILL,
  GOOGLE_FLOW_SKILL,
  WRITING_SKILL,
];

export const findBuiltInSkill = (slug: SkillSlug): BuiltInSkill | undefined =>
  BUILT_IN_SKILLS.find((skill) => skill.slug === slug);
