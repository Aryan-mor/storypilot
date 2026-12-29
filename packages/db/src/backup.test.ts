import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, expect, it } from "vitest";
import { z } from "zod";
import { closeDatabase, openDatabase, type Database } from "./database";
import { copyMigrationsBefore } from "./old-migrations";
import { insertProject } from "./projects/query";

const MIGRATIONS = path.resolve(import.meta.dirname, "../migrations");
const columnSchema = z.object({ name: z.string() });
const columnsOf = (db: DatabaseSync): string[] =>
  columnSchema
    .array()
    .parse(db.prepare("PRAGMA table_info(episode_texts)").all())
    .map(({ name }) => name);

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "storypilot-backup-"));
});

afterEach(() => {
  rmSync(folder, { force: true, recursive: true });
});

it("writes a readable backup of the old schema before the multilingual migration", () => {
  const file = path.join(folder, "storypilot.db");
  const old = openDatabase(file, copyMigrationsBefore(folder, "_multilingual"));
  insertProject(old, "Shop");
  closeDatabase(old);

  const db = openDatabase(file, MIGRATIONS);
  closeDatabase(db);

  const backup = `${file}.before-multilingual`;
  expect(existsSync(backup)).toBe(true);
  const copy = new DatabaseSync(backup);
  expect(columnsOf(copy)).not.toContain("language");
  expect(copy.prepare("SELECT name FROM projects").get()).toEqual({ name: "Shop" });
  copy.close();
});

it("does not migrate when the backup cannot be written", () => {
  const file = path.join(folder, "storypilot.db");
  const old = openDatabase(file, copyMigrationsBefore(folder, "_multilingual"));
  insertProject(old, "Shop");
  closeDatabase(old);
  mkdirSync(`${file}.before-multilingual`);

  expect(() => openDatabase(file, MIGRATIONS)).toThrow(/could not be opened or updated/);

  const left = new DatabaseSync(file);
  expect(columnsOf(left)).not.toContain("language");
  left.close();
});

it("keeps an earlier backup instead of overwriting it", () => {
  const file = path.join(folder, "storypilot.db");
  const old = openDatabase(file, copyMigrationsBefore(folder, "_multilingual"));
  insertProject(old, "First");
  closeDatabase(old);
  const first = openDatabase(file, MIGRATIONS);
  closeDatabase(first);

  const again: Database = openDatabase(file, MIGRATIONS);
  closeDatabase(again);
  const copy = new DatabaseSync(`${file}.before-multilingual`);
  expect(copy.prepare("SELECT name FROM projects").get()).toEqual({ name: "First" });
  copy.close();
});
