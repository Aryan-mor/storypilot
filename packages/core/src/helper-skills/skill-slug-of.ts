import type { Database } from "@packages/db/database";
import { findUserSkill } from "@packages/db/helper-skills/query";
import { skillSlugSchema, type SkillSlug } from "@packages/db/helper-skills/skill-slug";
import { findBuiltInSkill } from "./built-in/built-in-skills";

export const isSlugTaken = (db: Database, slug: SkillSlug): boolean =>
  findBuiltInSkill(slug) !== undefined || findUserSkill(db, slug) !== undefined;

const slugOf = (name: string): string =>
  name
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "")
    .slice(0, 50)
    .replaceAll(/-+$/g, "");

/** A free slug that is made from the name: "My hook" becomes "my-hook", then "my-hook-2". */
export const freeSlugFor = (db: Database, name: string): SkillSlug => {
  const base = slugOf(name).length >= 3 ? slugOf(name) : "skill";
  for (let number = 1; ; number += 1) {
    const slug = skillSlugSchema.parse(number === 1 ? base : `${base}-${String(number)}`);
    if (!isSlugTaken(db, slug)) {
      return slug;
    }
  }
};
