import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, openDatabase } from "@packages/db/database";
import { insertProject } from "@packages/db/projects/query";
import { insertStory, listStories } from "@packages/db/stories/query";
import { runCommand } from "./commands";
import type { CoreContext } from "./define-command";
import { MAX_PROJECT_NAME_LENGTH } from "./projects/project-limits";

const MISSING_ID = "0b9f4d5e-3c1a-4c57-9f0e-2d7b8a6c5e41";
const MIGRATIONS = path.resolve(import.meta.dirname, "../../db/migrations");

let context: CoreContext;

beforeEach(() => {
  context = { db: openDatabase(":memory:", MIGRATIONS) };
});

afterEach(() => {
  closeDatabase(context.db);
});

const names = (): unknown => runCommand(context, "projects.list", {});

describe("runCommand", () => {
  it("creates a project with a trimmed name and lists it", () => {
    const created = runCommand(context, "projects.create", { name: "  Bookshop  " });
    expect(created).toMatchObject({ ok: true, value: { name: "Bookshop" } });
    expect(names()).toEqual({ ok: true, value: [created.ok ? created.value : undefined] });
  });

  it.each([
    ["an empty name", "projects.create", { name: " " }, "Give the project a name"],
    [
      "a long name",
      "projects.create",
      { name: "a".repeat(MAX_PROJECT_NAME_LENGTH + 1) },
      "Use at most 80 characters",
    ],
    ["an unknown command", "toString", {}, "Unknown command"],
    [
      "a project that is gone",
      "projects.rename",
      { id: MISSING_ID, name: "New" },
      "This project no longer exists",
    ],
  ])("explains %s and changes nothing", (_case, name, input, problem) => {
    expect(runCommand(context, name, input)).toEqual({ ok: false, problem });
    expect(names()).toEqual({ ok: true, value: [] });
  });

  it("creates and renames a story, and keeps its project until the story is gone", () => {
    const project = insertProject(context.db, "Bookshop");
    const created = runCommand(context, "stories.create", {
      projectId: project.id,
      title: " Late letter ",
    });
    expect(created).toMatchObject({ ok: true, value: { title: "Late letter" } });
    const [story] = listStories(context.db);
    expect(runCommand(context, "stories.rename", { id: story?.id, title: "Letter" })).toMatchObject(
      { ok: true, value: { title: "Letter" } },
    );
    expect(runCommand(context, "projects.delete", { id: project.id })).toEqual({
      ok: false,
      problem: "Delete the stories of this project first",
    });
    runCommand(context, "stories.delete", { id: story?.id });
    expect(runCommand(context, "projects.delete", { id: project.id })).toMatchObject({ ok: true });
    expect(names()).toEqual({ ok: true, value: [] });
  });

  it("deletes the characters of a story together with it", () => {
    const story = insertStory(context.db, insertProject(context.db, "Shop").id, "Letter");
    const text = { description: "Tall", name: "Mina", outfit: "A coat" };
    expect(runCommand(context, "characters.create", { ...text, storyId: story.id })).toMatchObject({
      ok: true,
      value: { ...text, sheets: [] },
    });
    const listed = (): unknown => runCommand(context, "characters.list", { storyId: story.id });
    expect(listed()).toMatchObject({ value: [text] });
    runCommand(context, "stories.delete", { id: story.id });
    expect(listed()).toEqual({ ok: true, value: [] });
  });

  it("explains that the project of a new story is gone", () => {
    expect(runCommand(context, "stories.create", { projectId: MISSING_ID, title: "New" })).toEqual({
      ok: false,
      problem: "This project no longer exists",
    });
  });
});
