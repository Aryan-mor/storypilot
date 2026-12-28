import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { characterIdSchema } from "../characters/character-id";
import { listLooks } from "../characters/look-query";
import { listCharacters } from "../characters/query";
import { closeDatabase, openDatabase, type Database } from "../database";
import { copyMigrationsBefore } from "../old-migrations";
import { listPlaces } from "../places/query";
import { listStories } from "../stories/query";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../migrations");
const MINA = characterIdSchema.parse("5d1f0a7b-2c3e-4f60-8b9a-1c2d3e4f5a6b");

const OLD_ROWS = `
INSERT INTO projects (id, name, created_at) VALUES ('p', 'Shop', 1);
INSERT INTO stories (id, project_id, title, created_at) VALUES ('s', 'p', 'Letter', 1);
INSERT INTO characters (id, name, description, gender, picture, approved_at, created_at)
  VALUES ('${MINA}', 'Mina', 'Tall', 'woman', 'mina.png', 2, 1),
    ('arman', 'Arman', 'Short', 'man', 'arman.png', 3, 2),
    ('sam', 'Sam', 'Old', NULL, NULL, NULL, 3);
INSERT INTO looks (id, character_id, name, outfit, created_at, drawn_from, picture, approved_at)
  VALUES ('coat', '${MINA}', 'Coat', 'A coat', 1, 'mina.png', 'coat.png', 4);
INSERT INTO places (id, name, description, picture, approved_at, created_at)
  VALUES ('bakery', 'bakery', 'A counter', 'bakery.png', 5, 1);
INSERT INTO places (id, name, description, changed_from_id, created_at)
  VALUES ('burnt', 'burnt bakery', 'Black walls', 'bakery', 2);
`;

let db: Database;
let folder: string;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "storypilot-worlds-"));
  const file = path.join(folder, "old.db");
  const old = openDatabase(file, copyMigrationsBefore(folder, "_worlds"));
  old.$client.exec(OLD_ROWS);
  closeDatabase(old);
  db = openDatabase(file, MIGRATIONS);
});

afterEach(() => {
  closeDatabase(db);
  rmSync(folder, { force: true, recursive: true });
});

it("turns the gender into the kind, and keeps sheets and approvals", () => {
  expect(listCharacters(db)).toMatchObject([
    { approvedAt: new Date(2), kind: "woman", picture: "mina.png", world: "real" },
    { approvedAt: new Date(3), kind: "man", picture: "arman.png", world: "real" },
    { approvedAt: null, kind: null, picture: null, world: "real" },
  ]);
  expect(listLooks(db, MINA)).toMatchObject([
    { approvedAt: new Date(4), drawnFrom: "mina.png", picture: "coat.png" },
  ]);
});

it("puts every place and story into the real world", () => {
  expect(listPlaces(db)).toMatchObject([
    { approvedAt: new Date(5), picture: "bakery.png", world: "real" },
    { changedFromId: "bakery", world: "real" },
  ]);
  expect(listStories(db)).toMatchObject([{ title: "Letter", world: "real" }]);
});
