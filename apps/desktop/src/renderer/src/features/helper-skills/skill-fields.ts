import type { TextField } from "@/components/text-form";
import {
  MAX_SKILL_BODY_LENGTH,
  MAX_SKILL_DESCRIPTION_LENGTH,
  MAX_SKILL_NAME_LENGTH,
} from "@packages/core/helper-skills/skill-limits";

export type SkillText = Record<"body" | "description" | "name", string>;

export const SKILL_FIELDS: readonly TextField<keyof SkillText>[] = [
  { label: "Name", maxLength: MAX_SKILL_NAME_LENGTH, name: "name" },
  {
    hint: "When to use it, in a sentence. Agents read this to decide.",
    label: "When to use it",
    maxLength: MAX_SKILL_DESCRIPTION_LENGTH,
    name: "description",
  },
  {
    hint: "The rules or the guide. Markdown works: lists with a dash, headings with #.",
    isLong: true,
    label: "The skill",
    maxLength: MAX_SKILL_BODY_LENGTH,
    name: "body",
  },
];
