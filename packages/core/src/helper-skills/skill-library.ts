import type { Database } from "@packages/db/database";
import type { HelperSkillCategory } from "@packages/db/helper-skills/categories";
import {
  findUserSkill,
  listGlobalSwitches,
  listStorySwitches,
  listUserSkills,
} from "@packages/db/helper-skills/query";
import type { SkillSlug } from "@packages/db/helper-skills/skill-slug";
import type { HelperSkillRow } from "@packages/db/helper-skills/table";
import type { StoryId } from "@packages/db/stories/story-id";
import { BUILT_IN_SKILLS, findBuiltInSkill } from "./built-in/built-in-skills";
import type { BuiltInSkill, HelperSkill } from "./skill-types";

interface Switches {
  global: ReadonlyMap<SkillSlug, boolean>;
  story: ReadonlyMap<SkillSlug, boolean>;
}

const readSwitches = (db: Database, storyId: StoryId | undefined): Switches => ({
  global: listGlobalSwitches(db),
  story: storyId ? listStorySwitches(db, storyId) : new Map(),
});

type Parts = Omit<HelperSkill, "enabled" | "enabledForStory" | "enabledGlobally">;

/**
 * A skill is on unless the story or, without a say of the story, all stories turned it off.
 * A built-in skill that is an explicit option is off until somebody turns it on.
 */
const withSwitches = (parts: Parts, { global, story }: Switches): HelperSkill => {
  const enabledGlobally =
    global.get(parts.slug) ?? findBuiltInSkill(parts.slug)?.isOnByDefault ?? true;
  const enabledForStory = story.get(parts.slug) ?? null;
  return {
    ...parts,
    enabled: enabledForStory ?? enabledGlobally,
    enabledForStory,
    enabledGlobally,
  };
};

const fromBuiltIn = ({
  body,
  category,
  checks,
  description,
  name,
  slug,
  version,
}: BuiltInSkill): Parts => ({
  body,
  category,
  checks,
  description,
  name,
  scope: "global",
  slug,
  source: "builtin",
  storyId: null,
  version,
});

const fromRow = ({ body, category, description, name, slug, storyId }: HelperSkillRow): Parts => ({
  body,
  category,
  checks: [],
  description,
  name,
  scope: storyId ? "story" : "global",
  slug,
  source: "user",
  storyId,
  version: null,
});

/** A skill of one story is for that story only. A skill without a story is for all of them. */
const isVisible = ({ storyId }: HelperSkillRow, asked: StoryId | undefined): boolean =>
  asked === undefined || storyId === null || storyId === asked;

/**
 * Built-in skills first, then the user's by name. For a story, the skills of other stories are left
 * out and each skill says if it is on for that story.
 */
export const listSkills = (db: Database, storyId?: StoryId): HelperSkill[] => {
  const switches = readSwitches(db, storyId);
  return [
    ...BUILT_IN_SKILLS.map(fromBuiltIn),
    ...listUserSkills(db)
      .filter((row) => isVisible(row, storyId))
      .map(fromRow),
  ].map((parts) => withSwitches(parts, switches));
};

/** Undefined when no skill has this slug. */
export const findSkill = (
  db: Database,
  slug: SkillSlug,
  storyId?: StoryId,
): HelperSkill | undefined => {
  const builtIn = findBuiltInSkill(slug);
  const row = builtIn ? undefined : findUserSkill(db, slug);
  const parts = builtIn ? fromBuiltIn(builtIn) : row && fromRow(row);
  return parts && withSwitches(parts, readSwitches(db, storyId));
};

/** The one place that decides what is on for a story: its prompts, its checks and its agents use it. */
export const enabledSkills = (
  db: Database,
  storyId: StoryId,
  categories?: readonly HelperSkillCategory[],
): HelperSkill[] =>
  listSkills(db, storyId).filter(
    ({ category, enabled }) =>
      enabled && (categories === undefined || categories.includes(category)),
  );
