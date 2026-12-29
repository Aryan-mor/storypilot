import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listCharacters } from "@packages/db/characters/query";
import { closeDatabase, openDatabase } from "@packages/db/database";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import { deleteKind, insertKind, listKinds, setKindPicture } from "@packages/db/worlds/query";
import { BUILT_IN_WORLDS, type Kind } from "@packages/db/worlds/worlds";
import { sheetPrompt } from "../characters/sheet-prompt";
import { runCommand } from "../commands";
import type { CoreContext } from "../define-command";
import { shotPrompt } from "../storyboard/prompts";
import { describeWorlds } from "./describe-world";
import { mustFindKind, mustFindWorld } from "./must-find-world";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");
const PICTURE = pictureNameSchema.parse(`${"a".repeat(36)}.jpg`);
const DOG = {
  firstDescription: "A small brown terrier with floppy ears.",
  name: "Dog",
  subject: "animal",
} as const;
const OLD_MAN = {
  clothes: "a grey cardigan and brown trousers",
  firstDescription: "78 years old, thin white hair.",
  name: "Old man",
};
const HUMAN_WORDS = /person|adult|actor|A-pose|human|skin|dress the character|hair and clothing/i;

let context: CoreContext;

beforeEach(() => {
  context = { db: openDatabase(":memory:", MIGRATIONS) };
});

afterEach(() => {
  closeDatabase(context.db);
});

const run = (name: string, input: object = {}): unknown => runCommand(context, name, input);

const add = (kind: object, worldId = "real") => {
  expect(run("worlds.addKind", { ...kind, worldId })).toMatchObject({ ok: true });
  const added = listKinds(context.db, "real").at(-1);
  if (!added) {
    throw new Error("No kind");
  }
  return added;
};

const createCharacter = (kind: Kind, name: string): void => {
  const input = { description: "Small and brown", kind, name };
  expect(run("characters.create", input)).toMatchObject({ ok: true });
};

describe("kinds that the user adds to a world of the app", () => {
  it.each(BUILT_IN_WORLDS)("are listed after those of the %s world", (worldId) => {
    expect(run("worlds.addKind", { ...OLD_MAN, worldId })).toMatchObject({ ok: true });
    const world = describeWorlds(context.db).find(({ id }) => id === worldId);
    expect(world?.kinds.at(-1)).toMatchObject({ isBuiltIn: false, name: "Old man" });
    expect(world?.kinds.filter(({ isBuiltIn }) => isBuiltIn).length).toBeGreaterThan(3);
  });

  it("can be deleted only while no character has them", () => {
    const { id } = add(DOG);
    createCharacter(id, "Rex");
    createCharacter(id, "Bo");
    expect(run("worlds.deleteKind", { id })).toEqual({
      ok: false,
      problem: '"Rex", "Bo" are characters of this kind. Delete them first',
    });
    expect(() => {
      deleteKind(context.db, mustFindKind(context.db, id).id);
    }).toThrow();
    for (const character of listCharacters(context.db)) {
      run("characters.delete", { id: character.id });
    }
    expect(run("worlds.deleteKind", { id })).toMatchObject({ ok: true });
    expect(listKinds(context.db, "real")).toEqual([]);
  });

  it.each(["girl", "boy", "woman", "man"])("never takes away the shipped %s", (id) => {
    const problem = "The kinds that come with the app cannot be changed or deleted";
    expect(run("worlds.deleteKind", { id })).toEqual({ ok: false, problem });
    expect(run("worlds.updateKind", { ...OLD_MAN, id })).toEqual({ ok: false, problem });
  });

  it("cannot take the name of a shipped kind", () => {
    expect(run("worlds.addKind", { ...OLD_MAN, name: "girl", worldId: "real" })).toMatchObject({
      ok: false,
    });
    add(OLD_MAN);
    expect(run("worlds.addKind", { ...OLD_MAN, worldId: "real" })).toMatchObject({ ok: false });
  });

  it("get another name when an update ships a kind with theirs", () => {
    const text = { ...OLD_MAN, body: "", name: "Girl", subject: "adult" } as const;
    insertKind(context.db, "real", text);
    const names = describeWorlds(context.db)[0]?.kinds.map(({ name }) => name);
    expect(names).toContain("Girl");
    expect(names?.at(-1)).toBe("Girl (yours)");
  });

  it("leave the other settings of the world locked", () => {
    const changes = { id: "real", medium: "drawing", name: "Mine", style: "Ink" };
    expect(run("worlds.update", changes)).toMatchObject({ ok: false });
    expect(run("worlds.delete", { id: "real" })).toMatchObject({ ok: false });
  });

  it("draw an animal without clothes or words about people", () => {
    const { id } = add(DOG);
    const world = mustFindWorld(context.db, "real");
    const rex = { description: "Brown", kind: id, name: "Rex" };
    const prompts = [
      sheetPrompt(world, rex),
      sheetPrompt(world, rex, "A yellow raincoat"),
      shotPrompt({
        names: ["Rex"],
        picture: "Rex runs.",
        place: "park",
        subjects: ["animal"],
        time: "noon",
        world,
      }),
    ];
    expect(prompts[0]).toContain("It wears no clothes. Natural standing pose.");
    for (const prompt of prompts) {
      expect(prompt).not.toMatch(HUMAN_WORDS);
    }
  });

  it("take no outfit picture for an animal or a child", () => {
    const { id } = add(DOG);
    setKindPicture(context.db, id, PICTURE);
    const kind = describeWorlds(context.db)[0]?.kinds.at(-1);
    expect(kind).toMatchObject({ picture: null, subject: "animal" });
  });

  it.each([
    ["a child that is called an adult", { ...OLD_MAN, firstDescription: "9 years old" }],
    ["a pupil by name", { ...OLD_MAN, name: "Schoolgirl" }],
    ["a person that is called an animal", { ...DOG, firstDescription: "A boy in a dog suit" }],
    ["a child in a swimsuit", { ...OLD_MAN, clothes: "a swimsuit", subject: "child" }],
    ["an adult without clothes named", { ...OLD_MAN, clothes: "" }],
  ])("refuse %s", (_case, kind) => {
    expect(run("worlds.addKind", { ...kind, worldId: "real" })).toMatchObject({ ok: false });
    expect(listKinds(context.db, "real")).toEqual([]);
  });

  it("can be changed, and come along into a copy", () => {
    const { id } = add(OLD_MAN);
    setKindPicture(context.db, id, PICTURE);
    expect(run("worlds.updateKind", { ...OLD_MAN, id, name: "Grandpa" })).toMatchObject({
      ok: true,
    });
    expect(run("worlds.clone", { id: "real" })).toMatchObject({
      ok: true,
      value: { kinds: [{}, {}, {}, {}, { name: "Grandpa" }] },
    });
  });
});
