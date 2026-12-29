import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "../database";
import { episodeIdSchema } from "../episodes/episode-id";
import { copyMigrationsBefore } from "../old-migrations";
import { findScript } from "./query";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../migrations");
const EPISODE = episodeIdSchema.parse("3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41");

const OLD_ROWS = `
INSERT INTO projects (id, name, created_at) VALUES ('p', 'Shop', 1);
INSERT INTO stories (id, project_id, title, created_at) VALUES ('s', 'p', 'Letter', 1);
INSERT INTO episodes (id, story_id, number, created_at, language)
  VALUES ('${EPISODE}', 's', 1, 1, 'fa');
INSERT INTO scripts (id, episode_id, hook, options, question, created_at)
  VALUES ('0b9f4d5e-3c1a-4c57-9f0e-2d7b8a6c5e41', '${EPISODE}', 'نامه‌ای در نان', '["بخواند","بسوزاند"]', 'مینا چه کند؟', 1);
`;

let db: Database;
let folder: string;
let file: string;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "storypilot-endings-"));
  file = path.join(folder, "old.db");
  const old = openDatabase(file, copyMigrationsBefore(folder, "_episode_endings"));
  old.$client.exec(OLD_ROWS);
  closeDatabase(old);
  db = openDatabase(file, MIGRATIONS);
});

afterEach(() => {
  closeDatabase(db);
  rmSync(folder, { force: true, recursive: true });
});

it("keeps an older script as a question, with its vote text", () => {
  expect(findScript(db, EPISODE)).toMatchObject({
    ending: "question",
    hook: "نامه‌ای در نان",
    options: ["بخواند", "بسوزاند"],
    question: "مینا چه کند؟",
  });
});
