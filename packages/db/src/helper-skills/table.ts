import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { brandedText } from "../branded-text";
import { stories, storyId } from "../stories/table";
import { HELPER_SKILL_CATEGORIES } from "./categories";
import { skillSlugSchema } from "./skill-slug";

export const skillSlug = brandedText(skillSlugSchema);

/** The skills that the user wrote. The built-in skills are in the code and have no row here. */
export const helperSkills = sqliteTable(
  "helper_skills",
  {
    body: text("body").notNull(),
    category: text("category", { enum: HELPER_SKILL_CATEGORIES }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    /** When to use the skill, in a few words. */
    description: text("description").notNull(),
    name: text("name").notNull(),
    slug: skillSlug("slug").primaryKey(),
    /** Empty for a skill of every story. */
    storyId: storyId("story_id").references(() => stories.id, { onDelete: "cascade" }),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("helper_skills_story_id_idx").on(table.storyId)],
);

export type HelperSkillRow = typeof helperSkills.$inferSelect;

/** Whether a skill is on for all stories. A missing row means on. Built-in skills use it too. */
export const helperSkillSwitches = sqliteTable("helper_skill_switches", {
  enabled: integer("enabled", { mode: "boolean" }).notNull(),
  slug: skillSlug("slug").primaryKey(),
});

/** Whether a skill is on for one story. It wins over the switch for all stories. */
export const helperSkillStorySwitches = sqliteTable(
  "helper_skill_story_switches",
  {
    enabled: integer("enabled", { mode: "boolean" }).notNull(),
    slug: skillSlug("slug").notNull(),
    storyId: storyId("story_id")
      .notNull()
      .references(() => stories.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.storyId, table.slug] })],
);
