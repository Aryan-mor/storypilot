import { z } from "zod";
import { HELPER_SKILL_CATEGORIES } from "@packages/db/helper-skills/categories";
import {
  clearStorySwitch,
  deleteUserSkill,
  insertUserSkill,
  listUserSkills,
  setGlobalSwitch,
  setStorySwitch,
  updateUserSkill,
} from "@packages/db/helper-skills/query";
import { skillSlugSchema } from "@packages/db/helper-skills/skill-slug";
import { storyIdSchema } from "@packages/db/stories/story-id";
import { defineCommand } from "../define-command";
import { mustFindStory } from "../stories/must-find-story";
import { mustBeUserSkill, mustFindSkill } from "./must-find-skill";
import { listSkills } from "./skill-library";
import {
  MAX_SKILL_BODY_LENGTH,
  MAX_SKILL_DESCRIPTION_LENGTH,
  MAX_SKILL_NAME_LENGTH,
  MAX_USER_SKILLS,
} from "./skill-limits";
import { freeSlugFor, isSlugTaken } from "./skill-slug-of";
import type { HelperSkill } from "./skill-types";

const categorySchema = z.enum(HELPER_SKILL_CATEGORIES);

const nameSchema = z
  .string()
  .trim()
  .min(1, "Give the skill a name")
  .max(MAX_SKILL_NAME_LENGTH, `Use at most ${String(MAX_SKILL_NAME_LENGTH)} characters`);

const descriptionSchema = z
  .string()
  .trim()
  .min(1, "Say when to use the skill")
  .max(
    MAX_SKILL_DESCRIPTION_LENGTH,
    `Use at most ${String(MAX_SKILL_DESCRIPTION_LENGTH)} characters`,
  );

const bodySchema = z
  .string()
  .trim()
  .min(1, "Write the skill")
  .max(MAX_SKILL_BODY_LENGTH, `Use at most ${String(MAX_SKILL_BODY_LENGTH)} characters`);

const storyScopeSchema = storyIdSchema
  .optional()
  .describe("A story. Left out, the skill counts for all stories");

type Summary = Omit<HelperSkill, "body">;

const toSummary = ({ body: _body, ...summary }: HelperSkill): Summary => summary;

export const HELPER_SKILL_COMMANDS = {
  "helperSkills.create": defineCommand({
    description:
      "Write a new skill of your own: a named piece of production know-how, in markdown. It starts switched on. With storyId it is for that story only. Left out, slug is made from the name. Built-in skills cannot be created this way.",
    effect: "write",
    input: z.object({
      body: bodySchema.describe("The rules or the guide, in markdown"),
      category: categorySchema,
      description: descriptionSchema.describe("When to use the skill, in a sentence"),
      name: nameSchema,
      slug: skillSlugSchema.optional(),
      storyId: storyScopeSchema,
    }),
    run: ({ db }, { slug, storyId, ...content }) => {
      if (storyId) {
        mustFindStory(db, storyId);
      }
      if (listUserSkills(db).length >= MAX_USER_SKILLS) {
        throw new Error(`There are already ${String(MAX_USER_SKILLS)} skills of your own`);
      }
      if (slug && isSlugTaken(db, slug)) {
        throw new Error("Another skill has this slug. Choose another");
      }
      const created = insertUserSkill(
        db,
        slug ?? freeSlugFor(db, content.name),
        content,
        storyId ?? null,
      );
      return mustFindSkill(db, created.slug, storyId);
    },
  }),
  "helperSkills.delete": defineCommand({
    description:
      "Delete a skill of your own for good, with its switches. A built-in skill cannot be deleted: switch it off with helperSkills_setEnabled.",
    effect: "delete",
    input: z.object({ slug: skillSlugSchema }),
    run: ({ db }, { slug }) => {
      mustBeUserSkill(db, slug);
      deleteUserSkill(db, slug);
    },
  }),
  "helperSkills.get": defineCommand({
    description:
      "Read one skill in full: its markdown body, its category, whether it is built in, and whether it is on. With storyId, enabled says if it is on for that story. Load the enabled skills of the category before you write a script, a cover or a shot prompt.",
    effect: "read",
    input: z.object({ slug: skillSlugSchema, storyId: storyScopeSchema }),
    run: ({ db }, { slug, storyId }) => mustFindSkill(db, slug, storyId),
  }),
  "helperSkills.list": defineCommand({
    description:
      "List the helper skills: production know-how that the script writer, the checks of the import and you use. Each has a slug, category, a description of when to use it, whether it is built in or the user's, and whether it is on (enabled). Give storyId to see what is on for that story, and category or enabledOnly to narrow the list. Read a skill with helperSkills_get. Categories: script, hook, cover, wardrobe, sequence, image-provider, voice, subtitles.",
    effect: "read",
    input: z.object({
      category: categorySchema.optional(),
      enabledOnly: z.boolean().default(false),
      storyId: storyScopeSchema,
    }),
    run: ({ db }, { category, enabledOnly, storyId }) =>
      listSkills(db, storyId)
        .filter((skill) => category === undefined || skill.category === category)
        .filter((skill) => !enabledOnly || skill.enabled)
        .map(toSummary),
  }),
  "helperSkills.setEnabled": defineCommand({
    description:
      "Switch a skill on or off, a built-in one too. Without storyId it counts for all stories. With storyId it counts for that story only and wins over the switch for all stories: enabled null makes the story follow all stories again. A built-in skill that is off no longer feeds the prompts or runs its checks of the import.",
    effect: "write",
    input: z.object({
      enabled: z.boolean().nullable(),
      slug: skillSlugSchema,
      storyId: storyScopeSchema,
    }),
    run: ({ db }, { enabled, slug, storyId }) => {
      mustFindSkill(db, slug);
      if (storyId) {
        mustFindStory(db, storyId);
        if (enabled === null) {
          clearStorySwitch(db, storyId, slug);
        } else {
          setStorySwitch(db, storyId, slug, enabled);
        }
      } else if (enabled === null) {
        throw new Error("Give a storyId to follow the switch for all stories again");
      } else {
        setGlobalSwitch(db, slug, enabled);
      }
      return mustFindSkill(db, slug, storyId);
    },
  }),
  "helperSkills.update": defineCommand({
    description:
      "Change a skill of your own: its name, category, description or body. The slug stays. A built-in skill cannot be changed.",
    effect: "write",
    input: z.object({
      body: bodySchema.optional(),
      category: categorySchema.optional(),
      description: descriptionSchema.optional(),
      name: nameSchema.optional(),
      slug: skillSlugSchema,
    }),
    run: ({ db }, { slug, ...changes }) => {
      const skill = mustBeUserSkill(db, slug);
      if (Object.keys(changes).length === 0) {
        throw new Error("Give something to change");
      }
      updateUserSkill(db, slug, changes);
      return mustFindSkill(db, slug, skill.storyId ?? undefined);
    },
  }),
};
