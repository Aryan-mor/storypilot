import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "../database";
import { copyMigrationsBefore } from "../old-migrations";
import { findStory } from "./query";
import { storyIdSchema } from "./story-id";
import { DEFAULT_MAX_SECONDS, DEFAULT_MIN_SECONDS } from "./table";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../migrations");
const STORY = storyIdSchema.parse("3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41");

const OLD_ROWS = `
INSERT INTO projects (id, name, created_at) VALUES ('p', 'Shop', 1);
INSERT INTO stories (id, project_id, title, created_at, world)
  VALUES ('${STORY}', 'p', 'Letter', 1, 'real');
`;

let db: Database;
let folder: string;
let file: string;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "storypilot-episode-length-"));
  file = path.join(folder, "old.db");
  const old = openDatabase(file, copyMigrationsBefore(folder, "_episode_length"));
  old.$client.exec(OLD_ROWS);
  closeDatabase(old);
  db = openDatabase(file, MIGRATIONS);
});

afterEach(() => {
  closeDatabase(db);
  rmSync(folder, { force: true, recursive: true });
});

it("gives an older story the default episode length", () => {
  expect(findStory(db, STORY)).toMatchObject({
    maxSeconds: DEFAULT_MAX_SECONDS,
    minSeconds: DEFAULT_MIN_SECONDS,
    title: "Letter",
  });
});
