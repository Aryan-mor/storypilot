import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { flowProjectPathSchema } from "@packages/protocol/flow-project";
import { closeDatabase, openDatabase, type Database } from "../database";
import { deleteProject, insertProject } from "../projects/query";
import type { Project } from "../projects/table";
import {
  deleteStory,
  findStory,
  insertStory,
  listStories,
  setFlowProject,
  setStoryLength,
} from "./query";
import { DEFAULT_MAX_SECONDS, DEFAULT_MIN_SECONDS } from "./table";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../migrations");
const FLOW_PROJECT = flowProjectPathSchema.parse("/project/abc-123");

let db: Database;
let project: Project;

beforeEach(() => {
  db = openDatabase(":memory:", MIGRATIONS);
  project = insertProject(db, "Bookshop");
});

afterEach(() => {
  closeDatabase(db);
});

describe("stories", () => {
  it("lists the stories of one project, or all of them", () => {
    const other = insertProject(db, "Other");
    const story = insertStory(db, project.id, "نامه‌ی دیررسیده");
    insertStory(db, other.id, "Elsewhere");
    expect(listStories(db, project.id)).toEqual([story]);
    expect(listStories(db)).toHaveLength(2);
    expect(story).toMatchObject({
      maxSeconds: DEFAULT_MAX_SECONDS,
      minSeconds: DEFAULT_MIN_SECONDS,
    });
  });

  it("keeps a new length on that story only", () => {
    const first = insertStory(db, project.id, "First");
    const second = insertStory(db, project.id, "Second");
    expect(setStoryLength(db, first.id, { maxSeconds: 90, minSeconds: 40 })).toMatchObject({
      maxSeconds: 90,
      minSeconds: 40,
    });
    expect(findStory(db, second.id)).toMatchObject({
      maxSeconds: DEFAULT_MAX_SECONDS,
      minSeconds: DEFAULT_MIN_SECONDS,
    });
  });

  it("gives a Flow project only to the chosen story", () => {
    const first = insertStory(db, project.id, "First");
    const second = insertStory(db, project.id, "Second");
    setFlowProject(db, first.id, FLOW_PROJECT);
    expect(findStory(db, first.id)?.flowProjectPath).toBe(FLOW_PROJECT);
    expect(findStory(db, second.id)?.flowProjectPath).toBeNull();
  });

  it("keeps a project that still has stories", () => {
    const story = insertStory(db, project.id, "First");
    expect(() => {
      deleteProject(db, project.id);
    }).toThrow();
    deleteStory(db, story.id);
    deleteProject(db, project.id);
    expect(listStories(db)).toEqual([]);
  });
});
