import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, openDatabase } from "@packages/db/database";
import { runCommand } from "./commands";
import type { CoreContext } from "./define-command";
import { MAX_PROJECT_NAME_LENGTH } from "./projects/project-limits";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../db/migrations");

let context: CoreContext;

beforeEach(() => {
  context = { db: openDatabase(":memory:", MIGRATIONS) };
});

afterEach(() => {
  closeDatabase(context.db);
});

const names = (): unknown => runCommand(context, "projects.list", {});

describe("runCommand", () => {
  it("creates a project with a trimmed name and lists it", () => {
    const created = runCommand(context, "projects.create", { name: "  Bookshop  " });
    expect(created).toMatchObject({ ok: true, value: { name: "Bookshop" } });
    expect(names()).toEqual({ ok: true, value: [created.ok ? created.value : undefined] });
  });

  it.each([
    ["an empty name", "projects.create", { name: " " }, "Give the project a name"],
    [
      "a long name",
      "projects.create",
      { name: "a".repeat(MAX_PROJECT_NAME_LENGTH + 1) },
      "Use at most 80 characters",
    ],
    ["an unknown command", "toString", {}, "Unknown command"],
    [
      "a project that is gone",
      "projects.rename",
      { id: "0b9f4d5e-3c1a-4c57-9f0e-2d7b8a6c5e41", name: "New" },
      "This project no longer exists",
    ],
  ])("explains %s and changes nothing", (_case, name, input, problem) => {
    expect(runCommand(context, name, input)).toEqual({ ok: false, problem });
    expect(names()).toEqual({ ok: true, value: [] });
  });
});
