import type { Database } from "@packages/db/database";
import type { HelperSkillCategory } from "@packages/db/helper-skills/categories";
import type { StoryId } from "@packages/db/stories/story-id";
import { enabledSkills } from "./skill-library";
import { MAX_PROMPT_SKILL_LENGTH, MAX_PROMPT_SKILLS_LENGTH } from "./skill-limits";
import type { HelperSkill } from "./skill-types";

/** What the app's writer is told when it writes or changes a script. */
export const SCRIPT_PROMPT_CATEGORIES = [
  "script",
  "hook",
  "wardrobe",
  "sequence",
  "subtitles",
] as const satisfies readonly HelperSkillCategory[];

/** What the app's writer is told when it translates the lines of a script. */
export const TRANSLATION_PROMPT_CATEGORIES = [
  "subtitles",
] as const satisfies readonly HelperSkillCategory[];

const cut = (text: string, length: number): string => {
  if (text.length <= length) {
    return text;
  }
  const lines = text.slice(0, length).split("\n");
  // A whole line or none, so that a rule is never cut in two.
  return lines.length > 1 ? lines.slice(0, -1).join("\n") : (lines[0] ?? "");
};

const describe = ({ body, name }: HelperSkill): string =>
  `${name}:\n${cut(body.trim(), MAX_PROMPT_SKILL_LENGTH)}`;

/** Skills that no longer fit are left out as a whole. */
const fit = (blocks: readonly string[]): string[] => {
  const kept: string[] = [];
  let used = 0;
  for (const block of blocks) {
    used += block.length;
    if (used > MAX_PROMPT_SKILLS_LENGTH) {
      break;
    }
    kept.push(block);
  }
  return kept;
};

const INTRO =
  "Helper skills of this story: know-how for this kind of video. Follow them, and where they differ from the rules below, the rules below win.";

/**
 * The enabled skills of the categories, short, for a prompt. Empty when no skill is on, so that
 * the prompt stays as it was.
 */
export const skillsPrompt = (
  db: Database,
  storyId: StoryId,
  categories: readonly HelperSkillCategory[],
): string => {
  const blocks = fit(enabledSkills(db, storyId, categories).map(describe));
  return blocks.length === 0 ? "" : [INTRO, ...blocks].join("\n\n");
};
