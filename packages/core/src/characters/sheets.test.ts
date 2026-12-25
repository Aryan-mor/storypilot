import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertCharacter } from "@packages/db/characters/query";
import type { SheetKind } from "@packages/db/characters/sheet-kinds";
import { findSheet } from "@packages/db/characters/sheet-query";
import type { Character } from "@packages/db/characters/table";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import { insertProject } from "@packages/db/projects/query";
import { insertStory } from "@packages/db/stories/query";
import { splitFile, toFileInfo } from "@packages/protocol/files";
import { runCommand } from "../commands";
import { createFakeFlow, deliver, PICTURE, startsOf, type FakeFlow } from "../pictures/fake-flow";
import { approveCharacterSheet, startSheet } from "./sheets";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");
const TEXT = { description: "A tall woman, 40", name: "Mina", outfit: "A green coat" };

let character: Character;
let db: Database;
let flow: FakeFlow;
let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "storypilot-sheets-"));
  db = openDatabase(":memory:", MIGRATIONS);
  character = insertCharacter(db, insertStory(db, insertProject(db, "Shop").id, "Letter").id, TEXT);
  flow = createFakeFlow(folder);
});

afterEach(async () => {
  closeDatabase(db);
  await rm(folder, { force: true, recursive: true });
});

const start = (kind: SheetKind) =>
  startSheet({ db, folder, pictures: flow.pictures }, { characterId: character.id, kind });

const lastStart = () => startsOf(flow).at(-1);

const make = async (kind: SheetKind): Promise<void> => {
  expect(await start(kind)).toEqual({ ok: true });
  await deliver(flow);
};

const sheet = (kind: SheetKind) => findSheet(db, character.id, kind);

const approve = (kind: SheetKind): void => {
  const picture = sheet(kind)?.picture;
  expect(picture).toBeDefined();
  if (picture) {
    approveCharacterSheet(db, { characterId: character.id, kind }, picture);
  }
};

describe("character sheets", () => {
  it("draws the outfit only from an identity sheet that the user approved", async () => {
    await expect(start("outfit")).rejects.toThrow("Approve the identity sheet first");
    await make("identity");
    expect(lastStart()).toMatchObject({ references: [], request: { shape: "16:9" } });
    expect(sheet("identity")?.approvedAt).toBeNull();
    await expect(start("outfit")).rejects.toThrow("Approve the identity sheet first");
    approve("identity");
    await make("outfit");
    expect(lastStart()?.references).toEqual([toFileInfo(PICTURE)]);
    approve("outfit");
    expect(sheet("outfit")?.approvedAt).toBeInstanceOf(Date);
  });

  it("adds what the user wants different to this one drawing", async () => {
    const sheetId = { characterId: character.id, kind: "identity" } as const;
    await startSheet({ db, folder, pictures: flow.pictures }, sheetId, "Shorter hair");
    expect(lastStart()?.request.prompt).toContain("this picture: Shorter hair");
    await deliver(flow);
    await make("identity");
    expect(lastStart()?.request.prompt).not.toContain("Shorter hair");
  });

  it("drops the outfit sheet when the character gets a new identity sheet", async () => {
    await make("identity");
    approve("identity");
    await make("outfit");
    await make("identity");
    expect(sheet("identity")?.approvedAt).toBeNull();
    expect(sheet("outfit")).toBeUndefined();
  });

  it("does not approve a picture that was replaced", async () => {
    await make("identity");
    const old = sheet("identity");
    await make("identity");
    expect(() => {
      if (old) {
        approveCharacterSheet(db, old, old.picture);
      }
    }).toThrow("This picture was replaced");
  });

  it("withdraws the approval of what no longer fits the text", async () => {
    await make("identity");
    approve("identity");
    await make("outfit");
    approve("outfit");
    const update = (text: typeof TEXT) =>
      runCommand({ db }, "characters.update", { ...text, id: character.id });

    update({ ...TEXT, name: "Sara" });
    expect(sheet("outfit")?.approvedAt).toBeInstanceOf(Date);
    update({ ...TEXT, outfit: "A red coat" });
    expect(sheet("identity")?.approvedAt).toBeInstanceOf(Date);
    expect(sheet("outfit")?.approvedAt).toBeNull();
    update({ ...TEXT, description: "A short man, 60" });
    expect(sheet("identity")?.approvedAt).toBeNull();
  });

  it("says so when the character was deleted while Flow worked", async () => {
    expect(await start("identity")).toEqual({ ok: true });
    runCommand({ db }, "characters.delete", { id: character.id });
    const id = lastStart()?.id ?? "";
    flow.peer.receive({ file: toFileInfo(PICTURE), id, type: "pictureFile" });
    flow.peer.receive({ data: splitFile(PICTURE)[0] ?? "", id, type: "filePart" });
    await vi.waitFor(() => {
      expect(flow.pictures.state()).toMatchObject({ problem: "This character no longer exists" });
    });
  });
});
