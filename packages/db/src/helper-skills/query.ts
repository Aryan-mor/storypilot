import { and, asc, eq } from "drizzle-orm";
import type { Database } from "../database";
import type { StoryId } from "../stories/story-id";
import type { HelperSkillCategory } from "./categories";
import type { SkillSlug } from "./skill-slug";
import {
  helperSkills,
  helperSkillStorySwitches,
  helperSkillSwitches,
  type HelperSkillRow,
} from "./table";

export interface SkillContent {
  body: string;
  category: HelperSkillCategory;
  description: string;
  name: string;
}

/** What a change may set. A key that is undefined stays as it was. */
export type SkillChanges = { [Key in keyof SkillContent]?: SkillContent[Key] | undefined };

/** Every skill that the user wrote, by name. */
export const listUserSkills = (db: Database): HelperSkillRow[] =>
  db.select().from(helperSkills).orderBy(asc(helperSkills.name), helperSkills.slug).all();

export const findUserSkill = (db: Database, slug: SkillSlug): HelperSkillRow | undefined =>
  db.select().from(helperSkills).where(eq(helperSkills.slug, slug)).get();

export const insertUserSkill = (
  db: Database,
  slug: SkillSlug,
  content: SkillContent,
  storyId: StoryId | null,
): HelperSkillRow => {
  const now = new Date();
  return db
    .insert(helperSkills)
    .values({ ...content, createdAt: now, slug, storyId, updatedAt: now })
    .returning()
    .get();
};

/** Undefined when the skill does not exist. */
export const updateUserSkill = (
  db: Database,
  slug: SkillSlug,
  changes: SkillChanges,
): HelperSkillRow | undefined =>
  db
    .update(helperSkills)
    .set({ ...changes, updatedAt: new Date() })
    .where(eq(helperSkills.slug, slug))
    .returning()
    .get();

/** Also forgets its switches, because they point to it by name only. */
export const deleteUserSkill = (db: Database, slug: SkillSlug): void => {
  db.transaction(() => {
    db.delete(helperSkillSwitches).where(eq(helperSkillSwitches.slug, slug)).run();
    db.delete(helperSkillStorySwitches).where(eq(helperSkillStorySwitches.slug, slug)).run();
    db.delete(helperSkills).where(eq(helperSkills.slug, slug)).run();
  });
};

export const listGlobalSwitches = (db: Database): ReadonlyMap<SkillSlug, boolean> =>
  new Map(
    db
      .select()
      .from(helperSkillSwitches)
      .all()
      .map(({ enabled, slug }) => [slug, enabled]),
  );

export const listStorySwitches = (
  db: Database,
  storyId: StoryId,
): ReadonlyMap<SkillSlug, boolean> =>
  new Map(
    db
      .select()
      .from(helperSkillStorySwitches)
      .where(eq(helperSkillStorySwitches.storyId, storyId))
      .all()
      .map(({ enabled, slug }) => [slug, enabled]),
  );

export const setGlobalSwitch = (db: Database, slug: SkillSlug, enabled: boolean): void => {
  db.insert(helperSkillSwitches)
    .values({ enabled, slug })
    .onConflictDoUpdate({ set: { enabled }, target: helperSkillSwitches.slug })
    .run();
};

export const setStorySwitch = (
  db: Database,
  storyId: StoryId,
  slug: SkillSlug,
  enabled: boolean,
): void => {
  db.insert(helperSkillStorySwitches)
    .values({ enabled, slug, storyId })
    .onConflictDoUpdate({
      set: { enabled },
      target: [helperSkillStorySwitches.storyId, helperSkillStorySwitches.slug],
    })
    .run();
};

/** The story follows the switch for all stories again. */
export const clearStorySwitch = (db: Database, storyId: StoryId, slug: SkillSlug): void => {
  db.delete(helperSkillStorySwitches)
    .where(
      and(eq(helperSkillStorySwitches.storyId, storyId), eq(helperSkillStorySwitches.slug, slug)),
    )
    .run();
};
