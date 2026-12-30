import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertLook, listLooks, setLookReference } from "@packages/db/characters/look-query";
import { insertCharacter } from "@packages/db/characters/query";
import type { Character } from "@packages/db/characters/table";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import { findLibraryProject } from "@packages/db/library/query";
import { flowProjectPathSchema } from "@packages/db/stories/google-paths";
import { insertKind, setKindPicture } from "@packages/db/worlds/query";
import { BUILT_IN_KINDS, type BuiltInKind } from "@packages/db/worlds/worlds";
import { splitFile, toFileInfo } from "@packages/protocol/files";
import { NEW_FLOW_PROJECT } from "@packages/protocol/flow-project";
import { runCommand } from "../commands";
import { createFakeFlow, deliver, PICTURE, startsOf, type FakeFlow } from "../pictures/fake-flow";
import { savePicture } from "../pictures/picture-files";
import { MAX_PICTURE_NOTE_LENGTH } from "../pictures/picture-limits";
import { MAX_CHARACTER_NAME_LENGTH, MAX_DESCRIPTION_LENGTH } from "./character-limits";
import { chooseFacePhoto } from "./face-photo";
import { chooseLookReference } from "./look-reference";
import { mustFindCharacter } from "./must-find-character";
import { approveCharacterSheet, chooseSheet, isOutdated, startSheet, type SheetId } from "./sheets";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");
const TEXT = { description: "A tall woman, 40", name: "Mina" };
const LOOK = { name: "Coat", outfit: "A green coat" };

const PHOTO = { bytes: new Uint8Array(11), mediaType: "image/png" } as const;

type SheetKind = SheetId["kind"];

/** Different lengths, so that a test can tell which one was sent. */
const CLOTHES_BYTES: Record<BuiltInKind, number> = {
  boy: 11,
  demon: 7,
  girl: 9,
  man: 3,
  woman: 5,
};

let character: Character;
let clothes: Record<BuiltInKind, string>;
let db: Database;
let flow: FakeFlow;
let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "storypilot-sheets-"));
  clothes = {
    boy: path.join(folder, "boy.jpg"),
    demon: path.join(folder, "demon.jpg"),
    girl: path.join(folder, "girl.jpg"),
    man: path.join(folder, "man.jpg"),
    woman: path.join(folder, "woman.jpg"),
  };
  await Promise.all(
    BUILT_IN_KINDS.map((kind) => writeFile(clothes[kind], new Uint8Array(CLOTHES_BYTES[kind]))),
  );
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

const everyWorld = () => ({ anime: clothes, real: clothes, webtoon: clothes });

const sheetId = (kind: SheetKind): SheetId =>
  kind === "identity" ? { characterId: character.id, kind } : { kind, lookId: look().id };

const start = (kind: SheetKind) =>
  startSheet({ clothes: everyWorld(), db, folder, pictures: flow.pictures }, sheetId(kind));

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
    const tools = { clothes: everyWorld(), db, folder, pictures: flow.pictures };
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

describe("the outfit picture", () => {
  const update = (text: { description?: string; kind?: BuiltInKind }) =>
    runCommand({ db }, "characters.update", { ...TEXT, ...text, id: character.id });
  const clothesInfo = (kind: BuiltInKind) => ({
    bytes: CLOTHES_BYTES[kind],
    mediaType: "image/jpeg",
  });

  it.each(["woman", "man"] as const)("goes with the identity sheet of a %s", async (kind) => {
    update({ kind });
    await make("identity");
    expect(lastStart()?.references).toEqual([clothesInfo(kind)]);
    expect(lastStart()?.request.prompt).toContain("Outfit (locked)");
  });

  it("replaces the clothes of the description only for a character with a kind", async () => {
    const description = "A tall woman, 40\nWears: a red coat";
    update({ description });
    await make("identity");
    expect(lastStart()?.request.prompt).toContain("red coat");
    update({ description, kind: "woman" });
    await make("identity");
    expect(lastStart()?.request.prompt).not.toContain("red coat");
  });

  it("does not go with an outfit sheet", async () => {
    update({ kind: "woman" });
    await make("identity");
    approve("identity");
    await make("outfit");
    expect(lastStart()?.references).toEqual([toFileInfo(PICTURE)]);
  });

  it("changes with the kind, which only a new value changes", async () => {
    update({ kind: "woman" });
    await make("identity");
    approve("identity");
    update({});
    expect(mustFindCharacter(db, character.id).kind).toBe("woman");
    expect(sheet("identity").approvedAt).toBeInstanceOf(Date);
    update({ kind: "man" });
    expect(sheet("identity").approvedAt).toBeNull();
  });

  it("refuses the old name of the kind instead of dropping it", () => {
    const old = { ...TEXT, gender: "man", id: character.id };
    expect(runCommand({ db }, "characters.update", old)).toMatchObject({
      ok: false,
      problem: expect.stringContaining("gender") as string,
    });
  });

  it("sends the longest description with the longest note", async () => {
    runCommand({ db }, "characters.update", {
      description: "d".repeat(MAX_DESCRIPTION_LENGTH),
      kind: "woman",
      id: character.id,
      name: "n".repeat(MAX_CHARACTER_NAME_LENGTH),
    });
    const tools = { clothes: everyWorld(), db, folder, pictures: flow.pictures };
    const note = "x".repeat(MAX_PICTURE_NOTE_LENGTH);
    await expect(startSheet(tools, sheetId("identity"), note)).resolves.toEqual({ ok: true });
  });
});

describe("a reference picture of a look", () => {
  const chooseReference = () => chooseLookReference({ db, folder }, look().id, PHOTO);

  const dress = async (): Promise<void> => {
    await make("identity");
    approve("identity");
    await make("outfit");
  };

  it("goes to the service after the identity sheet, and the prompt says what it is for", async () => {
    await chooseReference();
    await dress();
    expect(lastStart()?.references).toEqual([toFileInfo(PICTURE), toFileInfo(PHOTO)]);
    expect(lastStart()?.request.prompt).toContain("Image 2 is a reference for the outfit");
  });

  it("withdraws the approval of the sheet when it is set or removed", async () => {
    await dress();
    approve("outfit");
    await chooseReference();
    expect(sheet("outfit").approvedAt).toBeNull();
    approve("outfit");
    runCommand({ db }, "looks.removeReference", { id: look().id });
    expect(sheet("outfit").approvedAt).toBeNull();
  });

  it("is not sent after the user removed it", async () => {
    await chooseReference();
    runCommand({ db }, "looks.removeReference", { id: look().id });
    await dress();
    expect(lastStart()?.references).toEqual([toFileInfo(PICTURE)]);
    expect(lastStart()?.request.prompt).not.toContain("reference for the outfit");
  });
});

describe("a face photo", () => {
  const FACE_LINE = "is a photo of this person";

  const choosePhoto = () => chooseFacePhoto({ db, folder }, character.id, PHOTO);
  const sizes = () => lastStart()?.references.map((file) => file.bytes);

  const useKind = (kind: BuiltInKind) => {
    runCommand({ db }, "characters.update", { ...TEXT, id: character.id, kind });
  };

  it("goes to the service after the outfit, and the prompt says which picture it is", async () => {
    useKind("woman");
    await choosePhoto();
    await make("identity");
    expect(sizes()).toEqual([CLOTHES_BYTES.woman, PHOTO.bytes.length]);
    expect(lastStart()?.request.prompt).toContain(`Image 2 ${FACE_LINE}`);
  });

  it("is the only picture of a character without a kind", async () => {
    await choosePhoto();
    await make("identity");
    expect(sizes()).toEqual([PHOTO.bytes.length]);
    expect(lastStart()?.request.prompt).toContain(`Image 1 ${FACE_LINE}`);
  });

  it("is not sent for an outfit sheet, which copies the identity sheet", async () => {
    await choosePhoto();
    await make("identity");
    approve("identity");
    await make("outfit");
    expect(lastStart()?.references).toEqual([toFileInfo(PICTURE)]);
    expect(lastStart()?.request.prompt).not.toContain(FACE_LINE);
  });

  it("keeps the approval, and can be removed again", async () => {
    await make("identity");
    const prompt = lastStart()?.request.prompt;
    approve("identity");
    await choosePhoto();
    expect(sheet("identity").approvedAt).toBeInstanceOf(Date);
    runCommand({ db }, "characters.removeFacePhoto", { id: character.id });
    expect(mustFindCharacter(db, character.id).facePhoto).toBeNull();
    await make("identity");
    expect(lastStart()).toMatchObject({ references: [], request: { prompt } });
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

describe("the sheet of a child", () => {
  const girl = () => insertCharacter(db, { description: "8 years old", kind: "girl", name: "Kim" });
  const tools = () => ({ clothes: everyWorld(), db, folder, pictures: flow.pictures });
  const identity = (characterId: Character["id"]): SheetId => ({ characterId, kind: "identity" });

  it.each(["girl", "boy"] as const)(
    "goes with the outfit picture of a %s, and the prompt points at image 1",
    async (kind) => {
      const { id } = insertCharacter(db, { description: "8 years old", kind, name: "Kim" });
      expect(await startSheet(tools(), identity(id))).toEqual({ ok: true });
      expect(lastStart()?.references).toEqual([
        { bytes: CLOTHES_BYTES[kind], mediaType: "image/jpeg" },
      ]);
      const prompt = lastStart()?.request.prompt ?? "";
      expect(prompt).toContain(
        "dress the child in exactly the outfit of image 1, a loose plain light-grey crew-neck T-shirt",
      );
      expect(prompt).toContain("Use image 1 for clothing only, never its background or layout.");
      expect(prompt).toContain("fully dressed in everyday children's clothes");
      expect(prompt).toContain("natural child proportions");
      expect(prompt).not.toContain("the child wears exactly");
    },
  );

  it("takes the outfit picture of the world of the child", async () => {
    const { id } = insertCharacter(db, {
      description: "5 years old",
      kind: "boy",
      name: "Kim",
      world: "anime",
    });
    const animeBoy = path.join(folder, "anime-boy.jpg");
    await writeFile(animeBoy, new Uint8Array(13));
    const clothes = { ...everyWorld(), anime: { ...everyWorld().anime, boy: animeBoy } };
    expect(
      await startSheet({ clothes, db, folder, pictures: flow.pictures }, identity(id)),
    ).toEqual({ ok: true });
    expect(lastStart()?.references).toEqual([{ bytes: 13, mediaType: "image/jpeg" }]);
  });

  it("goes with the outfit picture of a child kind of the user that has one", async () => {
    const kind = insertKind(db, "real", {
      body: "",
      clothes: "a loose grey T-shirt, loose charcoal trousers and white sneakers",
      firstDescription: "7 years old",
      name: "Pupil",
      subject: "child",
    });
    const picture = await savePicture(folder, "b".repeat(36), {
      bytes: new Uint8Array(17),
      mediaType: "image/jpeg",
    });
    setKindPicture(db, kind.id, picture);
    const { id } = insertCharacter(db, { description: "7 years old", kind: kind.id, name: "Kim" });
    expect(await startSheet(tools(), identity(id))).toEqual({ ok: true });
    expect(lastStart()?.references).toEqual([{ bytes: 17, mediaType: "image/jpeg" }]);
    expect(lastStart()?.request.prompt).toContain("outfit of image 1");
  });

  it("is still drawn from the clothes in words when a child kind of the user has no picture", async () => {
    const kind = insertKind(db, "real", {
      body: "",
      clothes: "a loose grey T-shirt, loose charcoal trousers and white sneakers",
      firstDescription: "7 years old",
      name: "Pupil",
      subject: "child",
    });
    const { id } = insertCharacter(db, { description: "7 years old", kind: kind.id, name: "Kim" });
    expect(await startSheet(tools(), identity(id))).toEqual({ ok: true });
    expect(lastStart()?.references).toEqual([]);
    expect(lastStart()?.request.prompt).toContain("the child wears exactly");
    expect(lastStart()?.request.prompt).not.toContain("image 1");
  });

  it("does not go with an outfit sheet of a child, which copies the identity sheet", async () => {
    const child = girl();
    insertLook(db, child.id, LOOK);
    const childIdentity = identity(child.id);
    expect(await startSheet(tools(), childIdentity)).toEqual({ ok: true });
    await deliver(flow);
    const drawn = mustFindCharacter(db, child.id).picture;
    if (!drawn) {
      throw new Error("No identity sheet");
    }
    approveCharacterSheet(db, childIdentity, drawn);
    const [childLook] = listLooks(db, child.id);
    if (!childLook) {
      throw new Error("No look");
    }
    expect(await startSheet(tools(), { kind: "outfit", lookId: childLook.id })).toEqual({
      ok: true,
    });
    expect(lastStart()?.references).toEqual([toFileInfo(PICTURE)]);
    expect(lastStart()?.request.prompt).not.toContain("outfit of image 1");
  });

  it("refuses a face photo and words that do not fit a child", async () => {
    const { id } = girl();
    await expect(startSheet(tools(), identity(id), "in a swimsuit")).rejects.toThrow("swimsuit");
    await expect(
      chooseFacePhoto({ db, folder }, id, { bytes: new Uint8Array(11), mediaType: "image/png" }),
    ).rejects.toThrow("without a photo");
    expect(startsOf(flow)).toEqual([]);
  });

  it("refuses a reference picture for a look, also one that was saved before", async () => {
    const child = girl();
    insertLook(db, child.id, LOOK);
    const [childLook] = listLooks(db, child.id);
    if (!childLook) {
      throw new Error("No look");
    }
    await expect(chooseLookReference({ db, folder }, childLook.id, PHOTO)).rejects.toThrow(
      "without a reference picture",
    );
    expect(await startSheet(tools(), identity(child.id))).toEqual({ ok: true });
    await deliver(flow);
    const drawn = mustFindCharacter(db, child.id).picture;
    if (!drawn) {
      throw new Error("No identity sheet");
    }
    approveCharacterSheet(db, identity(child.id), drawn);
    setLookReference(db, childLook.id, await savePicture(folder, "c".repeat(36), PHOTO));
    await expect(startSheet(tools(), { kind: "outfit", lookId: childLook.id })).rejects.toThrow(
      "Remove the reference picture first",
    );
  });
});
