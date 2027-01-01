import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import { insertProject } from "@packages/db/projects/query";
import { insertStory } from "@packages/db/stories/query";
import type { StoryId } from "@packages/db/stories/story-id";
import { runCommand } from "../commands";
import { changePrompt, writePrompt, type StoryBrief } from "../scripts/script-prompt";
import { WORLDS } from "../worlds/worlds";
import { MAX_PROMPT_SKILL_LENGTH, MAX_PROMPT_SKILLS_LENGTH } from "./skill-limits";
import {
  SCRIPT_PROMPT_CATEGORIES,
  skillsPrompt,
  TRANSLATION_PROMPT_CATEGORIES,
} from "./skill-prompt";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");

let db: Database;
let storyId: StoryId;

beforeEach(() => {
  db = openDatabase(":memory:", MIGRATIONS);
  storyId = insertStory(db, insertProject(db, "Shop").id, "Letter").id;
});

afterEach(() => {
  closeDatabase(db);
});

const BRIEF: StoryBrief = {
  cast: new Map(),
  ending: "to_be_continued",
  episodeNumber: 1,
  idea: "A letter",
  language: "en",
  maxSeconds: 180,
  minSeconds: 60,
  places: new Map(),
  title: "Letter",
  world: WORLDS.real,
};

it("gives the writer the whole of dialogue coverage and leaves the continuous option out", () => {
  const skills = skillsPrompt(db, storyId, SCRIPT_PROMPT_CATEGORIES);
  expect(skills).toContain("Cut on every speaker change");
  expect(skills).toContain("Shot continuity");
  expect(skills).toContain("180-degree rule");
  expect(skills).not.toContain("Continuous sequence");
  expect(skills).toContain("Writing: English first");
  runCommand({ db }, "helperSkills.setEnabled", { enabled: true, slug: "continuous-sequence" });
  expect(skillsPrompt(db, storyId, SCRIPT_PROMPT_CATEGORIES)).toContain("Continuous sequence");
});

it("tells the writer the enabled skills of the script categories before the rules", () => {
  const skills = skillsPrompt(db, storyId, SCRIPT_PROMPT_CATEGORIES);
  expect(skills).toContain("Hook: the first 15 seconds");
  expect(skills).toContain("Wardrobe by story day");
  expect(skills).not.toContain("Cover: one face");
  expect(skills).not.toContain("Google Flow: minors");

  for (const prompt of [
    writePrompt({ ...BRIEF, skills }, null),
    changePrompt(
      { ...BRIEF, skills },
      {
        ending: "to_be_continued",
        hook: "h",
        looks: [],
        options: [],
        places: [],
        question: "",
        scenes: [],
        teaser: "",
      },
      "Shorter",
    ),
  ]) {
    expect(prompt).toContain("Helper skills of this story");
    expect(prompt.indexOf("Hook: the first 15 seconds")).toBeLessThan(
      prompt.indexOf("Rules for the story:"),
    );
  }
});

it("leaves the prompt as it was when no skill is on", () => {
  expect(writePrompt(BRIEF, null)).not.toContain("Helper skills");
  expect(writePrompt({ ...BRIEF, skills: "" }, null)).toBe(writePrompt(BRIEF, null));
});

it("leaves out a skill that is switched off for the story", () => {
  runCommand({ db }, "helperSkills.setEnabled", {
    enabled: false,
    slug: "wardrobe-by-story-day",
    storyId,
  });
  expect(skillsPrompt(db, storyId, SCRIPT_PROMPT_CATEGORIES)).not.toContain(
    "Wardrobe by story day",
  );
});

it("gives a translation only the writing skills", () => {
  const skills = skillsPrompt(db, storyId, TRANSLATION_PROMPT_CATEGORIES);
  expect(skills).toContain("colloquial Persian");
  expect(skills).not.toContain("Hook");
});

it("keeps a long skill of the user inside the limits, cut at a whole line", () => {
  const line = "- A rule of the user that is not short at all.";
  const body = Array.from({ length: 100 }, () => line).join("\n");
  runCommand({ db }, "helperSkills.create", {
    body,
    category: "script",
    description: "Long",
    name: "Long skill",
  });
  const skills = skillsPrompt(db, storyId, ["script"]);
  const block = skills.slice(skills.indexOf("Long skill:"));
  expect(block.length).toBeLessThanOrEqual(MAX_PROMPT_SKILL_LENGTH + "Long skill:\n".length);
  expect(block.endsWith(line)).toBe(true);
  expect(skills.length).toBeLessThanOrEqual(MAX_PROMPT_SKILLS_LENGTH + 200);
});

it("keeps the skills of the script prompt short next to the rules", () => {
  expect(skillsPrompt(db, storyId, SCRIPT_PROMPT_CATEGORIES).length).toBeLessThan(
    MAX_PROMPT_SKILLS_LENGTH + 200,
  );
});
