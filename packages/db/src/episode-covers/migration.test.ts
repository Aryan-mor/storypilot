import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "../database";
import { episodeIdSchema } from "../episodes/episode-id";
import { copyMigrationsBefore } from "../old-migrations";
import { pictureNameSchema } from "../pictures/picture-name";
import { storyIdSchema } from "../stories/story-id";
import { findEpisodeCover, listEpisodeCovers, saveCoverBackground } from "./query";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../migrations");
const EPISODE = episodeIdSchema.parse("3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41");
const STORY = storyIdSchema.parse("4f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41");
const PICTURE = pictureNameSchema.parse("11111111-1111-1111-1111-111111111111.png");

const OLD_ROWS = `
INSERT INTO projects (id, name, created_at) VALUES ('p', 'Shop', 1);
INSERT INTO stories (id, project_id, title, created_at) VALUES ('${STORY}', 'p', 'Letter', 1);
INSERT INTO episodes (id, story_id, number, created_at, language)
  VALUES ('${EPISODE}', '${STORY}', 1, 1, 'fa');
`;

let db: Database;
let folder: string;
let file: string;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "storypilot-covers-"));
  file = path.join(folder, "old.db");
  const old = openDatabase(file, copyMigrationsBefore(folder, "_episode_covers"));
  old.$client.exec(OLD_ROWS);
  closeDatabase(old);
  db = openDatabase(file, MIGRATIONS);
});

afterEach(() => {
  closeDatabase(db);
  rmSync(folder, { force: true, recursive: true });
});

it("has no cover for an older episode, until one is saved", () => {
  expect(listEpisodeCovers(db, EPISODE)).toEqual([]);
  saveCoverBackground(db, EPISODE, "fa", { picture: PICTURE, source: "upload" });
  expect(findEpisodeCover(db, EPISODE, "fa")).toMatchObject({
    backgroundSource: "upload",
    status: "idle",
  });
});

it("still deletes the cover when the episode it belongs to is deleted", () => {
  saveCoverBackground(db, EPISODE, "fa", { picture: PICTURE, source: "upload" });
  db.$client.exec(`DELETE FROM episodes WHERE id = '${EPISODE}'`);
  expect(listEpisodeCovers(db, EPISODE)).toEqual([]);
});
