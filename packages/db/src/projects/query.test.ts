import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "../database";
import { deleteProject, insertProject, listProjects, renameProject } from "./query";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../migrations");

let folder: string;
let db: Database;

const open = (): Database => openDatabase(path.join(folder, "test.db"), MIGRATIONS);

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "storypilot-db-"));
  db = open();
});

afterEach(() => {
  closeDatabase(db);
  rmSync(folder, { recursive: true });
});

describe("openDatabase", () => {
  it("names the file and the reason when the file is not a database", () => {
    const file = path.join(folder, "broken.db");
    writeFileSync(file, "this is not a database ".repeat(400));
    expect(() => openDatabase(file, MIGRATIONS)).toThrow(/broken\.db\n.*not a database/);
  });
});

describe("projects", () => {
  it("keeps projects after the file is closed and opened again", () => {
    const project = insertProject(db, "نامه‌ی دیررسیده");
    closeDatabase(db);
    db = open();
    expect(listProjects(db)).toEqual([project]);
  });

  it("renames and deletes only the chosen project", () => {
    const first = insertProject(db, "First");
    const second = insertProject(db, "Second");
    expect(renameProject(db, first.id, "Renamed")).toEqual({ ...first, name: "Renamed" });
    deleteProject(db, second.id);
    expect(listProjects(db).map(({ name }) => name)).toEqual(["Renamed"]);
  });

  it("returns nothing when the renamed project is gone", () => {
    const project = insertProject(db, "Gone");
    deleteProject(db, project.id);
    expect(renameProject(db, project.id, "New name")).toBeUndefined();
  });
});
