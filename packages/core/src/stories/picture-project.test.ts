import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import { insertProject } from "@packages/db/projects/query";
import { flowProjectPathSchema } from "@packages/db/stories/google-paths";
import { deleteStory, insertStory } from "@packages/db/stories/query";
import type { Story } from "@packages/db/stories/table";
import { libraryPictureProject } from "../library/library-picture-project";
import { storyPictureProject } from "./picture-project";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");
const FLOW_PROJECT = flowProjectPathSchema.parse("/project/abc-123");

let db: Database;
let story: Story;

beforeEach(() => {
  db = openDatabase(":memory:", MIGRATIONS);
  story = insertStory(db, insertProject(db, "Bookshop").id, "Late letter");
});

afterEach(() => {
  closeDatabase(db);
});

describe("storyPictureProject", () => {
  it("has nothing saved until a project was opened", () => {
    const project = storyPictureProject(db, story.id);
    expect(project).toMatchObject({ name: `storypilot-story-${story.id}`, saved: null });
    project.onOpened(FLOW_PROJECT);
    expect(storyPictureProject(db, story.id).saved).toBe(FLOW_PROJECT);
  });

  it("explains that the story is gone", () => {
    deleteStory(db, story.id);
    expect(() => storyPictureProject(db, story.id)).toThrow("This story no longer exists");
  });
});

describe("libraryPictureProject", () => {
  it("remembers the one project of the library", () => {
    const project = libraryPictureProject(db);
    expect(project).toMatchObject({ name: "storypilot-library", saved: null });
    project.onOpened(FLOW_PROJECT);
    expect(libraryPictureProject(db).saved).toBe(FLOW_PROJECT);
  });
});
