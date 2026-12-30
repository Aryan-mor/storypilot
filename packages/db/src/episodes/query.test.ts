import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "../database";
import { insertProject } from "../projects/query";
import { deleteStory, insertStory } from "../stories/query";
import type { StoryId } from "../stories/story-id";
import { deleteEpisode, describeEpisode, insertEpisode, listEpisodes } from "./query";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../migrations");

let db: Database;
let storyId: StoryId;

const numbers = (): number[] => listEpisodes(db, storyId).map(({ number }) => number);

beforeEach(() => {
  db = openDatabase(":memory:", MIGRATIONS);
  storyId = insertStory(db, insertProject(db, "Shop").id, "Letter").id;
});

afterEach(() => {
  closeDatabase(db);
});

describe("episodes", () => {
  it("count on in each story, in the original language of the story", () => {
    const first = insertEpisode(db, storyId);
    describeEpisode(db, first.id, { idea: "A letter", language: "en" });
    expect(insertEpisode(db, storyId)).toMatchObject({ idea: null, language: "en", number: 2 });
    const other = insertStory(db, insertProject(db, "Other").id, "Elsewhere");
    expect(insertEpisode(db, other.id)).toMatchObject({ language: "en", number: 1 });
    expect(numbers()).toEqual([1, 2]);
  });

  it("keep their numbers when one between them is deleted", () => {
    const [, second] = [insertEpisode(db, storyId), insertEpisode(db, storyId)];
    insertEpisode(db, storyId);
    deleteEpisode(db, second.id);
    expect(numbers()).toEqual([1, 3]);
    expect(insertEpisode(db, storyId).number).toBe(4);
  });

  it("are deleted with their story", () => {
    insertEpisode(db, storyId);
    deleteStory(db, storyId);
    expect(numbers()).toEqual([]);
  });
});
