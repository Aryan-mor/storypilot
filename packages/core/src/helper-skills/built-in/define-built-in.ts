import { skillSlugSchema } from "@packages/db/helper-skills/skill-slug";
import type { BuiltInSkill } from "../skill-types";

type BuiltInParts = Omit<BuiltInSkill, "checks" | "slug" | "version"> &
  Partial<Pick<BuiltInSkill, "checks">> & { slug: string };

/** The first version of a built-in skill. Raise `version` when its text improves. */
export const defineBuiltIn = ({ checks = [], slug, ...rest }: BuiltInParts): BuiltInSkill => ({
  ...rest,
  checks,
  slug: skillSlugSchema.parse(slug),
  version: 1,
});
