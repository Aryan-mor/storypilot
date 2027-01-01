import { skillSlugSchema } from "@packages/db/helper-skills/skill-slug";
import type { BuiltInSkill } from "../skill-types";

type BuiltInParts = Omit<BuiltInSkill, "checks" | "isOnByDefault" | "slug" | "version"> &
  Partial<Pick<BuiltInSkill, "checks" | "isOnByDefault" | "version">> & { slug: string };

/** Starts at version 1 and is on for every story. Raise `version` when its text improves. */
export const defineBuiltIn = ({
  checks = [],
  isOnByDefault = true,
  slug,
  version = 1,
  ...rest
}: BuiltInParts): BuiltInSkill => ({
  ...rest,
  checks,
  isOnByDefault,
  slug: skillSlugSchema.parse(slug),
  version,
});
