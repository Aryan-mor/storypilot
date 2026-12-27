import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "../database";
import { episodeIdSchema } from "../episodes/episode-id";
import { listUsedIdentities, listUsedSheets } from "../episodes/query";
import { copyMigrationsBefore } from "../old-migrations";
import { characterIdSchema } from "./character-id";
import { listLooks } from "./look-query";
import { findCharacter } from "./query";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../migrations");
const MINA = characterIdSchema.parse("5d1f0a7b-2c3e-4f60-8b9a-1c2d3e4f5a6b");
const EPISODE = episodeIdSchema.parse("3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41");

const OLD_ROWS = `
INSERT INTO projects (id, name, created_at) VALUES ('p', 'Shop', 1);
INSERT INTO stories (id, project_id, title, created_at) VALUES ('s', 'p', 'Letter', 1);
INSERT INTO episodes (id, story_id, number, created_at) VALUES ('${EPISODE}', 's', 1, 1);
INSERT INTO characters (id, name, description, picture, approved_at, created_at)
  VALUES ('${MINA}', 'Mina', 'Tall', 'face.png', 2, 1);
INSERT INTO episode_characters (episode_id, character_id) VALUES ('${EPISODE}', '${MINA}');
INSERT INTO looks (id, character_id, name, outfit, created_at, drawn_from, picture, approved_at)
  VALUES ('main', '${MINA}', 'Main', 'A coat', 1, 'face.png', 'coat.png', 3),
    ('hurt', '${MINA}', 'Hurt', 'One arm in a cast', 1, 'face.png', 'cast.png', 4);
INSERT INTO episode_looks (episode_id, look_id, picture)
  VALUES ('${EPISODE}', 'main', 'old-coat.png'), ('${EPISODE}', 'hurt', 'cast.png');
`;

let db: Database;
let folder: string;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "storypilot-characters-"));
  const file = path.join(folder, "old.db");
  const old = openDatabase(file, copyMigrationsBefore(folder, "_no_main_look"));
  old.$client.exec(OLD_ROWS);
  closeDatabase(old);
  db = openDatabase(file, MIGRATIONS);
});

afterEach(() => {
  closeDatabase(db);
  rmSync(folder, { force: true, recursive: true });
});

it("makes the first look the character's own sheet, and keeps what episodes use", () => {
  expect(findCharacter(db, MINA)).toMatchObject({
    approvedAt: new Date(3),
    description: "Tall\nWears: A coat",
    picture: "coat.png",
  });
  expect([...listUsedIdentities(db, EPISODE).values()]).toEqual(["old-coat.png"]);
  expect([...listUsedSheets(db, EPISODE).values()]).toEqual(["cast.png"]);
});

it("keeps the other looks, which do not count as outdated", () => {
  expect(listLooks(db, MINA)).toMatchObject([
    { approvedAt: new Date(4), drawnFrom: "coat.png", name: "Hurt", picture: "cast.png" },
  ]);
});
