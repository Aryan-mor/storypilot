import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { listCharacters } from "../characters/query";
import { closeDatabase, openDatabase, type Database } from "../database";
import { copyMigrationsBefore } from "../old-migrations";
import { deleteKind, deleteOwnWorld, listKinds } from "./query";
import { ownKindIdSchema, ownWorldIdSchema } from "./world-id";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../migrations");
const INK = ownWorldIdSchema.parse("5d1f0a7b-2c3e-4f60-8b9a-1c2d3e4f5a6b");
const ELF = ownKindIdSchema.parse("6d1f0a7b-2c3e-4f60-8b9a-1c2d3e4f5a6b");

const OLD_ROWS = `
INSERT INTO worlds (id, name, medium, style, face, background, created_at)
  VALUES ('${INK}', 'Ink', 'drawing', 'Ink', '', '', 1);
INSERT INTO world_kinds (id, world_id, name, clothes, body, first_description, picture, created_at)
  VALUES ('${ELF}', '${INK}', 'Elf', 'A tunic', '', 'Tall', 'elf.png', 1);
INSERT INTO characters (id, name, description, kind, world, created_at)
  VALUES ('lio', 'Lio', 'Tall', '${ELF}', '${INK}', 1);
`;

let db: Database;
let folder: string;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "storypilot-added-kinds-"));
  const file = path.join(folder, "old.db");
  const old = openDatabase(file, copyMigrationsBefore(folder, "_added_kinds"));
  old.$client.exec(OLD_ROWS);
  closeDatabase(old);
  db = openDatabase(file, MIGRATIONS);
});

afterEach(() => {
  closeDatabase(db);
  rmSync(folder, { force: true, recursive: true });
});

it("keeps the kinds of the user, which are adults, and their characters", () => {
  expect(listKinds(db, INK)).toMatchObject([{ name: "Elf", picture: "elf.png", subject: "adult" }]);
  expect(listCharacters(db)).toMatchObject([{ kind: ELF, name: "Lio" }]);
  expect(listKinds(db, "real")).toEqual([]);
});

it("refuses to delete a kind that a character has", () => {
  const inUse = expect.objectContaining({
    message: "A character is of this kind",
  }) as unknown;
  expect(() => {
    deleteKind(db, ELF);
  }).toThrow(expect.objectContaining({ cause: inUse }) as Error);
  expect(() => {
    deleteOwnWorld(db, INK);
  }).toThrow();
  expect(listKinds(db, INK)).toHaveLength(1);
});
