import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import { insertProject } from "@packages/db/projects/query";
import { flowProjectPathSchema } from "@packages/db/stories/google-paths";
import { deleteStory, insertStory } from "@packages/db/stories/query";
import type { Story } from "@packages/db/stories/table";
import { NEW_FLOW_PROJECT } from "@packages/protocol/flow-project";
import { storyFlowTarget } from "./flow-target";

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

describe("storyFlowTarget", () => {
  it("asks for a new project once, then uses the one that Flow opened", () => {
    const target = storyFlowTarget(db, story.id);
    expect(target.project).toBe(NEW_FLOW_PROJECT);
    target.onOpened(FLOW_PROJECT);
    expect(storyFlowTarget(db, story.id).project).toBe(FLOW_PROJECT);
  });

  it("explains that the story is gone", () => {
    deleteStory(db, story.id);
    expect(() => storyFlowTarget(db, story.id)).toThrow("This story no longer exists");
  });
});
