import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, openDatabase } from "@packages/db/database";
import { insertEpisode } from "@packages/db/episodes/query";
import { listGlobalSwitches, listStorySwitches } from "@packages/db/helper-skills/query";
import { skillSlugSchema } from "@packages/db/helper-skills/skill-slug";
import { insertProject } from "@packages/db/projects/query";
import { deleteStory, insertStory } from "@packages/db/stories/query";
import { runCommand } from "../commands";
import type { CoreContext } from "../define-command";
import { BUILT_IN_SKILLS } from "./built-in/built-in-skills";
import { enabledSkills } from "./skill-library";

const like = (value: object): object => expect.objectContaining(value) as object;
const text = (part: string): string => expect.stringContaining(part) as string;

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");

let context: CoreContext;

beforeEach(() => {
  context = { db: openDatabase(":memory:", MIGRATIONS) };
});

afterEach(() => {
  closeDatabase(context.db);
});

const story = () => {
  const created = insertStory(context.db, insertProject(context.db, "Shop").id, "Letter");
  insertEpisode(context.db, created.id);
  return created;
};

const run = (name: string, input: unknown) => {
  const result = runCommand(context, name, input);
  if (!result.ok) {
    throw new Error(result.problem);
  }
  return result.value;
};

const fail = (name: string, input: unknown) => {
  const result = runCommand(context, name, input);
  if (result.ok) {
    throw new Error("The command worked");
  }
  return result.problem;
};

const OWN = {
  body: "- Never open on a sunrise.",
  category: "hook",
  description: "Use when you open an episode.",
  name: "No sunrise",
} as const;

const slugs = (skills: unknown): string[] =>
  Array.isArray(skills) ? skills.map((skill: { slug: string }) => skill.slug) : [];

describe("built-in skills", () => {
  it("ships the eleven skills of the brief, each with a unique slug and a body", () => {
    expect(BUILT_IN_SKILLS).toHaveLength(11);
    expect(new Set(BUILT_IN_SKILLS.map(({ slug }) => slug)).size).toBe(11);
    for (const { body, description, name } of BUILT_IN_SKILLS) {
      expect([body, description, name].every((text) => text.trim() !== "")).toBe(true);
    }
  });

  it("lists them first, read only, switched on", () => {
    const skills = run("helperSkills.list", {});
    expect(skills).toHaveLength(11);
    expect(skills).toContainEqual(
      like({ enabled: true, slug: "hook-first-15-seconds", source: "builtin" }),
    );
    expect(skills).not.toContainEqual(like({ body: text("") }));
  });

  it("keeps dialogue coverage on and the continuous sequence an option that is off", () => {
    const skills = run("helperSkills.list", {});
    expect(skills).toContainEqual(
      like({ enabled: true, slug: "dialogue-coverage", source: "builtin" }),
    );
    expect(skills).toContainEqual(
      like({ enabled: false, enabledGlobally: false, slug: "continuous-sequence" }),
    );
    run("helperSkills.setEnabled", { enabled: true, slug: "continuous-sequence" });
    expect(run("helperSkills.list", {})).toContainEqual(
      like({ enabled: true, slug: "continuous-sequence" }),
    );
  });

  it("reads a built-in skill in full", () => {
    expect(run("helperSkills.get", { slug: "cover-face-headline-safe-zone" })).toMatchObject({
      body: text("1080x1080"),
      category: "cover",
      source: "builtin",
      version: 1,
    });
  });

  it("cannot be changed or deleted", () => {
    const problem = /cannot be changed or deleted/;
    expect(fail("helperSkills.update", { name: "Mine", slug: "hook-first-15-seconds" })).toMatch(
      problem,
    );
    expect(fail("helperSkills.delete", { slug: "hook-first-15-seconds" })).toMatch(problem);
  });
});

describe("skills of the user", () => {
  it("creates, reads, changes and deletes a skill, making the slug from the name", () => {
    const created = run("helperSkills.create", OWN);
    expect(created).toMatchObject({
      enabled: true,
      scope: "global",
      slug: "no-sunrise",
      source: "user",
    });
    expect(run("helperSkills.get", { slug: "no-sunrise" })).toMatchObject({ body: OWN.body });

    expect(
      run("helperSkills.update", { body: "- Open on a face.", slug: "no-sunrise" }),
    ).toMatchObject({
      body: "- Open on a face.",
      name: "No sunrise",
    });
    expect(run("helperSkills.delete", { slug: "no-sunrise" })).toBeUndefined();
    expect(fail("helperSkills.get", { slug: "no-sunrise" })).toBe("This skill no longer exists");
  });

  it("gives a second skill with the same name another slug and refuses a taken slug", () => {
    run("helperSkills.create", OWN);
    expect(run("helperSkills.create", OWN)).toMatchObject({ slug: "no-sunrise-2" });
    expect(fail("helperSkills.create", { ...OWN, slug: "no-sunrise" })).toMatch(/Another skill/);
    expect(fail("helperSkills.create", { ...OWN, slug: "hook-first-15-seconds" })).toMatch(
      /Another skill/,
    );
  });

  it.each([
    ["an empty body", { body: " " }, "Write the skill"],
    ["no name", { name: "" }, "Give the skill a name"],
    ["an unknown category", { category: "music" }, "Invalid option"],
    ["a bad slug", { slug: "Bad Slug" }, "Use lower case letters"],
  ])("refuses %s", (_case, change, problem) => {
    expect(fail("helperSkills.create", { ...OWN, ...change })).toContain(problem);
  });

  it("refuses an update that changes nothing", () => {
    run("helperSkills.create", OWN);
    expect(fail("helperSkills.update", { slug: "no-sunrise" })).toBe("Give something to change");
  });

  it("belongs to one story and is seen only there, and goes with the story", () => {
    const first = story();
    const second = story();
    run("helperSkills.create", { ...OWN, storyId: first.id });
    expect(slugs(run("helperSkills.list", { storyId: first.id }))).toContain("no-sunrise");
    expect(slugs(run("helperSkills.list", { storyId: second.id }))).not.toContain("no-sunrise");
    expect(run("helperSkills.get", { slug: "no-sunrise" })).toMatchObject({
      scope: "story",
      storyId: first.id,
    });
    deleteStory(context.db, first.id);
    expect(fail("helperSkills.get", { slug: "no-sunrise" })).toBe("This skill no longer exists");
  });

  it("filters the list by category and by what is on", () => {
    run("helperSkills.create", OWN);
    run("helperSkills.setEnabled", { enabled: false, slug: "no-sunrise" });
    expect(slugs(run("helperSkills.list", { category: "hook" }))).toEqual([
      "hook-first-15-seconds",
      "no-sunrise",
    ]);
    expect(slugs(run("helperSkills.list", { category: "hook", enabledOnly: true }))).toEqual([
      "hook-first-15-seconds",
    ]);
  });
});

describe("switching skills on and off", () => {
  it("switches a skill for all stories, a built-in one too", () => {
    const { id } = story();
    run("helperSkills.setEnabled", { enabled: false, slug: "pacing-no-long-silence" });
    expect(run("helperSkills.get", { slug: "pacing-no-long-silence" })).toMatchObject({
      enabled: false,
      enabledGlobally: false,
    });
    expect(slugs(enabledSkills(context.db, id))).not.toContain("pacing-no-long-silence");
    run("helperSkills.setEnabled", { enabled: true, slug: "pacing-no-long-silence" });
    expect(slugs(enabledSkills(context.db, id))).toContain("pacing-no-long-silence");
  });

  it("switches a skill for one story only, and that wins over all stories", () => {
    const first = story();
    const second = story();
    run("helperSkills.setEnabled", {
      enabled: false,
      slug: "wardrobe-by-story-day",
      storyId: first.id,
    });
    expect(slugs(enabledSkills(context.db, first.id))).not.toContain("wardrobe-by-story-day");
    expect(slugs(enabledSkills(context.db, second.id))).toContain("wardrobe-by-story-day");

    run("helperSkills.setEnabled", { enabled: false, slug: "wardrobe-by-story-day" });
    run("helperSkills.setEnabled", {
      enabled: true,
      slug: "wardrobe-by-story-day",
      storyId: second.id,
    });
    expect(slugs(enabledSkills(context.db, second.id))).toContain("wardrobe-by-story-day");
    expect(
      run("helperSkills.get", { slug: "wardrobe-by-story-day", storyId: second.id }),
    ).toMatchObject({
      enabled: true,
      enabledForStory: true,
      enabledGlobally: false,
    });

    run("helperSkills.setEnabled", {
      enabled: null,
      slug: "wardrobe-by-story-day",
      storyId: second.id,
    });
    expect(slugs(enabledSkills(context.db, second.id))).not.toContain("wardrobe-by-story-day");
  });

  it("narrows the enabled skills to categories", () => {
    const { id } = story();
    expect(
      new Set(enabledSkills(context.db, id, ["cover"]).map(({ category }) => category)),
    ).toEqual(new Set(["cover"]));
  });

  it("forgets the switches of a deleted skill", () => {
    const { id } = story();
    run("helperSkills.create", OWN);
    run("helperSkills.setEnabled", { enabled: false, slug: "no-sunrise" });
    run("helperSkills.setEnabled", { enabled: false, slug: "no-sunrise", storyId: id });
    run("helperSkills.delete", { slug: "no-sunrise" });
    const slug = skillSlugSchema.parse("no-sunrise");
    expect(listGlobalSwitches(context.db).has(slug)).toBe(false);
    expect(listStorySwitches(context.db, id).has(slug)).toBe(false);
  });

  it("refuses a missing skill and a switch for all stories that follows nothing", () => {
    expect(fail("helperSkills.setEnabled", { enabled: true, slug: "no-such-skill" })).toBe(
      "This skill no longer exists",
    );
    expect(
      fail("helperSkills.setEnabled", { enabled: null, slug: "hook-first-15-seconds" }),
    ).toMatch(/storyId/);
  });
});
