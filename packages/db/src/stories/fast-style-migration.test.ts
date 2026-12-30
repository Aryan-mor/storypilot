import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "../database";
import { copyMigrationsBefore } from "../old-migrations";
import {
  DEFAULT_LINE_GAP_MS,
  DEFAULT_MUSIC_TRACK,
  DEFAULT_PACE,
  DEFAULT_SUBTITLE_STYLE,
} from "./defaults";
import { findStory } from "./query";
import { storyIdSchema } from "./story-id";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../migrations");
const STORY = storyIdSchema.parse("9b1c2d3e-4f5a-4b6c-8d7e-0f1a2b3c4d5e");

const OLD_ROWS = `
INSERT INTO projects (id, name, created_at) VALUES ('p', 'Shop', 1);
INSERT INTO stories (id, project_id, title, created_at, world, languages, original_language)
  VALUES ('${STORY}', 'p', 'East Lynne', 1, 'real', '["en","fa"]', 'en');
INSERT INTO story_follow_texts (story_id, language, text) VALUES ('${STORY}', 'fa', 'فالو کن');
`;

let db: Database;
let folder: string;
let file: string;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "storypilot-fast-style-"));
  file = path.join(folder, "old.db");
  const old = openDatabase(file, copyMigrationsBefore(folder, "_fast_style"));
  old.$client.exec(OLD_ROWS);
  closeDatabase(old);
  db = openDatabase(file, MIGRATIONS);
});

afterEach(() => {
  closeDatabase(db);
  rmSync(folder, { force: true, recursive: true });
});

it("adds fast-style defaults while preserving languages and story_follow_texts index", () => {
  expect(findStory(db, STORY)).toMatchObject({
    languages: ["en", "fa"],
    lineGapMs: DEFAULT_LINE_GAP_MS,
    musicTrack: DEFAULT_MUSIC_TRACK,
    originalLanguage: "en",
    pace: DEFAULT_PACE,
    subtitleStyle: DEFAULT_SUBTITLE_STYLE,
    title: "East Lynne",
  });
  const indexes = db.$client
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'story_follow_texts'",
    )
    .all() as { name: string }[];
  expect(indexes.map(({ name }) => name)).toContain("story_follow_texts_story_id_idx");
});
