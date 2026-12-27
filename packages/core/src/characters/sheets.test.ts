import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertLook, listLooks } from "@packages/db/characters/look-query";
import { insertCharacter } from "@packages/db/characters/query";
import type { Character } from "@packages/db/characters/table";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import { findLibraryProject } from "@packages/db/library/query";
import { splitFile, toFileInfo } from "@packages/protocol/files";
import { flowProjectPathSchema, NEW_FLOW_PROJECT } from "@packages/protocol/flow-project";
import { runCommand } from "../commands";
import { createFakeFlow, deliver, PICTURE, startsOf, type FakeFlow } from "../pictures/fake-flow";
import { mustFindCharacter } from "./must-find-character";
import { approveCharacterSheet, chooseSheet, isOutdated, startSheet, type SheetId } from "./sheets";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");
const TEXT = { description: "A tall woman, 40", name: "Mina" };
const LOOK = { name: "Coat", outfit: "A green coat" };

type SheetKind = SheetId["kind"];

let character: Character;
let db: Database;
let flow: FakeFlow;
let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "storypilot-sheets-"));
  db = openDatabase(":memory:", MIGRATIONS);
  character = insertCharacter(db, TEXT);
  insertLook(db, character.id, LOOK);
  flow = createFakeFlow(folder);
});

afterEach(async () => {
  closeDatabase(db);
  await rm(folder, { force: true, recursive: true });
});

const look = () => {
  const [first] = listLooks(db, character.id);
  if (!first) {
    throw new Error("The character has no look");
  }
  return first;
};

const sheetId = (kind: SheetKind): SheetId =>
  kind === "identity" ? { characterId: character.id, kind } : { kind, lookId: look().id };

const start = (kind: SheetKind) =>
  startSheet({ db, folder, pictures: flow.pictures }, sheetId(kind));

const lastStart = () => startsOf(flow).at(-1);

const make = async (kind: SheetKind): Promise<void> => {
  expect(await start(kind)).toEqual({ ok: true });
  await deliver(flow);
};

const sheet = (kind: SheetKind) =>
  kind === "identity" ? mustFindCharacter(db, character.id) : look();

const approve = (kind: SheetKind): void => {
  const picture = sheet(kind).picture;
  expect(picture).toBeTruthy();
  if (picture) {
    approveCharacterSheet(db, sheetId(kind), picture);
  }
};

describe("character sheets", () => {
  it("draws the outfit only from an identity sheet that the user approved", async () => {
    await expect(start("outfit")).rejects.toThrow("Approve the identity sheet first");
    await make("identity");
    expect(lastStart()).toMatchObject({ references: [], request: { shape: "16:9" } });
    expect(sheet("identity").approvedAt).toBeNull();
    await expect(start("outfit")).rejects.toThrow("Approve the identity sheet first");
    approve("identity");
    await make("outfit");
    expect(lastStart()?.references).toEqual([toFileInfo(PICTURE)]);
    approve("outfit");
    expect(sheet("outfit").approvedAt).toBeInstanceOf(Date);
  });

  it("adds what the user wants different to this one drawing", async () => {
    const tools = { db, folder, pictures: flow.pictures };
    await startSheet(tools, sheetId("identity"), "Shorter hair");
    expect(lastStart()?.request.prompt).toContain("this picture: Shorter hair");
    await deliver(flow);
    await make("identity");
    expect(lastStart()?.request.prompt).not.toContain("Shorter hair");
  });

  it("keeps the outfit sheet after a new identity sheet, but it has to be made again", async () => {
    await make("identity");
    approve("identity");
    await make("outfit");
    approve("outfit");
    const { picture } = sheet("outfit");
    await make("identity");
    approve("identity");
    expect(sheet("outfit")).toMatchObject({ approvedAt: null, picture });
    expect(runCommand({ db }, "characters.list", {})).toMatchObject({
      value: [{ looks: [{ isOutdated: true }] }],
    });
    expect(() => {
      approve("outfit");
    }).toThrow("Make it again first");
    await make("outfit");
    approve("outfit");
  });

  it("draws all sheets in the library's own Flow project", async () => {
    await start("identity");
    const { flowProject, id } = lastStart() ?? {};
    expect(flowProject).toBe(NEW_FLOW_PROJECT);
    const path = flowProjectPathSchema.parse("/project/library-1");
    flow.peer.receive({ id: id ?? "", path, type: "flowProjectOpened" });
    await deliver(flow);
    expect(findLibraryProject(db)).toBe(path);
    await start("identity");
    expect(lastStart()?.flowProject).toBe(path);
  });

  it("does not approve a picture that was replaced", async () => {
    await make("identity");
    const { picture } = sheet("identity");
    await make("identity");
    expect(() => {
      if (picture) {
        approveCharacterSheet(db, sheetId("identity"), picture);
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
    expect(sheet("outfit").approvedAt).toBeInstanceOf(Date);
    runCommand({ db }, "looks.update", { ...LOOK, id: look().id, outfit: "A red coat" });
    expect(sheet("identity").approvedAt).toBeInstanceOf(Date);
    expect(sheet("outfit").approvedAt).toBeNull();
    update({ ...TEXT, description: "A short man, 60" });
    expect(sheet("identity").approvedAt).toBeNull();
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

describe("choosing the user's own picture", () => {
  const choose = (kind: SheetKind) => chooseSheet({ db, folder }, sheetId(kind), PICTURE);

  it("takes it as the sheet, which still waits for approval", async () => {
    await expect(choose("outfit")).rejects.toThrow("Approve the identity sheet first");
    await choose("identity");
    expect(sheet("identity").picture).toBeTruthy();
    expect(sheet("identity").approvedAt).toBeNull();
    approve("identity");
    await choose("outfit");
    approve("outfit");
    expect(isOutdated(mustFindCharacter(db, character.id), look())).toBe(false);
    expect(startsOf(flow)).toEqual([]);
  });
});
