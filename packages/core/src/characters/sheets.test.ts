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
import { splitFile, toFileInfo, type PictureFile } from "@packages/protocol/files";
import type { JobOrder, JobReport } from "@packages/protocol/jobs";
import type { Peer } from "@packages/protocol/peer";
import { runCommand } from "../commands";
import { createChromeJobs } from "../extension-link/chrome-jobs";
import { createPictureMaker, type PictureMaker } from "../pictures/picture-maker";
import { approveCharacterSheet, startSheet } from "./sheets";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");
const PICTURE: PictureFile = { bytes: Uint8Array.from([1, 2, 3]), mediaType: "image/jpeg" };
const TEXT = { description: "A tall woman, 40", name: "Mina", outfit: "A green coat" };

let character: Character;
let db: Database;
let flow: Peer<JobReport>;
let folder: string;
let orders: JobOrder[];
let pictures: PictureMaker;

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "storypilot-sheets-"));
  db = openDatabase(":memory:", MIGRATIONS);
  character = insertCharacter(db, insertStory(db, insertProject(db, "Shop").id, "Letter").id, TEXT);
  const chrome = createChromeJobs();
  pictures = createPictureMaker({ chrome, folder, onChange: () => undefined });
  orders = [];
  flow = chrome.onConnected((order) => {
    orders.push(order);
  });
});

afterEach(async () => {
  closeDatabase(db);
  await rm(folder, { force: true, recursive: true });
});

const start = (kind: SheetKind) =>
  startSheet({ db, folder, pictures }, { characterId: character.id, kind });

const lastStart = () => orders.findLast((order) => order.type === "pictureStart");

const make = async (kind: SheetKind): Promise<void> => {
  expect(await start(kind)).toEqual({ ok: true });
  const id = lastStart()?.id ?? "";
  flow.receive({ file: toFileInfo(PICTURE), id, type: "pictureFile" });
  for (const data of splitFile(PICTURE)) {
    flow.receive({ data, id, type: "filePart" });
  }
  await vi.waitFor(() => {
    expect(pictures.state().state).not.toBe("working");
  });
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
    flow.receive({ file: toFileInfo(PICTURE), id, type: "pictureFile" });
    flow.receive({ data: splitFile(PICTURE)[0] ?? "", id, type: "filePart" });
    await vi.waitFor(() => {
      expect(pictures.state()).toMatchObject({ problem: "This character no longer exists" });
    });
  });
});
