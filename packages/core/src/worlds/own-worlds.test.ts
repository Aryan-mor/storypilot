import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { approveIdentity, listCharacters, saveIdentity } from "@packages/db/characters/query";
import { closeDatabase, openDatabase } from "@packages/db/database";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import { listPlaces } from "@packages/db/places/query";
import { insertProject } from "@packages/db/projects/query";
import { listKinds, listOwnWorlds, setKindPicture } from "@packages/db/worlds/query";
import { kindSchema } from "@packages/db/worlds/world-id";
import { BUILT_IN_WORLDS } from "@packages/db/worlds/worlds";
import { MAX_PROMPT_LENGTH, MAX_REFERENCES } from "@packages/pictures/picture-limits";
import { MAX_CHARACTER_NAME_LENGTH } from "../characters/character-limits";
import { sheetPrompt, withFacePhoto } from "../characters/sheet-prompt";
import { runCommand } from "../commands";
import type { CoreContext } from "../define-command";
import { changedPlacePrompt, placePrompt } from "../places/place-prompt";
import { MAX_PEOPLE, TEXT_LENGTHS } from "../scripts/script-limits";
import { shotPrompt } from "../storyboard/prompts";
import { mustFindWorld } from "./must-find-world";
import { outfitPrompt } from "./outfit-pictures";
import {
  MAX_BACKGROUND_LENGTH,
  MAX_BODY_LENGTH,
  MAX_CLOTHES_LENGTH,
  MAX_FACE_LENGTH,
  MAX_KIND_NAME_LENGTH,
  MAX_STYLE_LENGTH,
  MAX_WORLD_NAME_LENGTH,
} from "./world-limits";
import { kindsOf, kindWords, WORLDS } from "./worlds";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");
const PICTURE = pictureNameSchema.parse(`${"a".repeat(36)}.jpg`);
const INK = {
  face: "Sharp eyes",
  medium: "drawing",
  name: "Ink",
  style: "Ink and watercolour, soft colours",
};
const ELF = {
  body: "Long pointed ears",
  clothes: "a plain green tunic.",
  firstDescription: "A tall elf, 120, silver hair.",
  name: "Elf",
};

let context: CoreContext;

beforeEach(() => {
  context = { db: openDatabase(":memory:", MIGRATIONS) };
});

afterEach(() => {
  closeDatabase(context.db);
});

const run = (name: string, input: object = {}): unknown => runCommand(context, name, input);

const makeWorld = (text: object = INK, kind: object = ELF) => {
  run("worlds.create", text);
  const [{ id: worldId } = { id: "" }] = listOwnWorlds(context.db);
  run("worlds.addKind", { ...kind, worldId });
  const world = mustFindWorld(context.db, listOwnWorlds(context.db)[0]?.id ?? "real");
  const [kindId = ""] = Object.keys(world.kinds);
  return { kindId, world, worldId };
};

const approvedElf = () => {
  const made = makeWorld();
  const elf = { description: "Tall", kind: made.kindId, name: "Lio", world: made.worldId };
  run("characters.create", elf);
  const [{ id } = { id: undefined }] = listCharacters(context.db);
  if (!id) {
    throw new Error("No character");
  }
  saveIdentity(context.db, id, PICTURE);
  approveIdentity(context.db, id, PICTURE);
  return { ...made, id };
};

const isApproved = (): boolean => listCharacters(context.db)[0]?.approvedAt !== null;

describe("worlds of the user", () => {
  it("draw with their own words, and keep characters adults", () => {
    const { kindId, world } = makeWorld();
    const [kind] = Object.keys(world.kinds);
    expect(kind).toBe(kindId);
    const prompt = sheetPrompt(world, {
      description: "Silver hair",
      kind: kindSchema.parse(kindId),
      name: "Lio",
    });
    expect(prompt).toContain(
      "Ink and watercolour, soft colours. Every person is an adult. Sharp eyes.",
    );
    expect(prompt).toContain("Long pointed ears. An adult, with an adult face");
    expect(prompt).toContain("outfit of image 1, a plain green tunic, with the same cut");
    expect(prompt).not.toMatch(/35mm|photorealistic|3D render/);
  });

  it("can take photos", () => {
    const { world } = makeWorld({ ...INK, medium: "photo", style: "Warm desert light" });
    const place = placePrompt(world, { description: "A tent", name: "camp" });
    expect(place).toContain("Photorealistic film still");
    expect(place).not.toContain("Not a photograph");
    expect(place).not.toMatch(/person is an adult|human proportions/);
    const [saved] = listOwnWorlds(context.db);
    expect(saved && outfitPrompt(saved, "a cloak")).toContain("A photograph, not a drawing.");
    expect(place).toContain("Warm desert light.");
  });

  it.each(["drawing", "photo"])(
    "fit a shot and a place with the longest words, and a usual sheet, as %s",
    (medium) => {
      const long = (length: number): string => "x".repeat(length);
      const { kindId, world } = makeWorld(
        {
          background: long(MAX_BACKGROUND_LENGTH),
          face: long(MAX_FACE_LENGTH),
          medium,
          name: long(MAX_WORLD_NAME_LENGTH),
          style: long(MAX_STYLE_LENGTH),
        },
        {
          body: long(MAX_BODY_LENGTH),
          clothes: long(MAX_CLOTHES_LENGTH),
          firstDescription: "A person",
          name: long(MAX_KIND_NAME_LENGTH),
        },
      );
      const person = {
        description: long(300),
        kind: kindSchema.parse(kindId),
        name: long(MAX_CHARACTER_NAME_LENGTH),
      };
      const place = {
        description: long(TEXT_LENGTHS.placeDescription),
        name: long(TEXT_LENGTHS.placeName),
      };
      const prompts = [
        sheetPrompt(world, person),
        withFacePhoto(sheetPrompt(world, person), MAX_REFERENCES),
        sheetPrompt(world, person, long(300)),
        placePrompt(world, place),
        changedPlacePrompt(world, place),
        shotPrompt({
          names: Array.from({ length: MAX_PEOPLE }, () => long(MAX_CHARACTER_NAME_LENGTH)),
          picture: long(TEXT_LENGTHS.picture),
          place: long(TEXT_LENGTHS.placeName),
          time: long(TEXT_LENGTHS.time),
          world,
        }),
      ];
      expect(Math.max(...prompts.map((prompt) => prompt.length))).toBeLessThanOrEqual(
        MAX_PROMPT_LENGTH,
      );
    },
  );

  it("ask for an outfit without a person", () => {
    makeWorld();
    const [world] = listOwnWorlds(context.db);
    expect(world && outfitPrompt(world, "a cloak.")).toBe(
      "Costume reference picture, front view: a cloak. Ink and watercolour, soft colours. Only the clothes, shaped as if worn: no person, no body parts, no mannequin. Plain light-gray background. A drawing, not a photograph. No text, labels or watermarks.",
    );
  });

  it("withdraw approvals only when pictures would look different", () => {
    const { kindId, worldId } = approvedElf();
    run("worlds.update", { ...INK, id: worldId, name: "Ink wash" });
    run("worlds.updateKind", { ...ELF, firstDescription: "Another one", id: kindId });
    expect(isApproved()).toBe(true);
    run("worlds.updateKind", { ...ELF, clothes: "a red cloak", id: kindId });
    expect(isApproved()).toBe(false);
  });

  it("withdraw the approvals of the world after a new style", () => {
    const { worldId } = approvedElf();
    run("places.create", { description: "Trees", name: "wood", world: worldId });
    run("worlds.update", { ...INK, id: worldId, style: "Oil painting" });
    expect(isApproved()).toBe(false);
    expect(listPlaces(context.db)).toMatchObject([{ approvedAt: null }]);
  });

  it("cannot be deleted while something is in them", () => {
    const { id, kindId, worldId } = approvedElf();
    expect(run("worlds.delete", { id: worldId })).toMatchObject({ ok: false });
    expect(run("worlds.deleteKind", { id: kindId })).toEqual({
      ok: false,
      problem: '"Lio" is a character of this kind. Delete it first',
    });
    run("characters.delete", { id });
    expect(run("worlds.delete", { id: worldId })).toMatchObject({ ok: true });
    expect(listOwnWorlds(context.db)).toEqual([]);
  });

  it("keep their names apart", () => {
    const { worldId } = makeWorld();
    expect(run("worlds.create", { ...INK, name: "anime" })).toMatchObject({ ok: false });
    expect(run("worlds.create", INK)).toMatchObject({ ok: false });
    expect(run("worlds.addKind", { ...ELF, name: "elf", worldId })).toMatchObject({ ok: false });
  });

  it("take a story, and refuse an id that is none", () => {
    const { id: projectId } = insertProject(context.db, "Shop");
    const { worldId } = makeWorld();
    expect(run("stories.create", { projectId, title: "Leaf", world: worldId })).toMatchObject({
      ok: true,
    });
    const unknown = "00000000-0000-4000-8000-000000000000";
    expect(run("stories.create", { projectId, title: "Root", world: unknown })).toEqual({
      ok: false,
      problem: "There is no such world",
    });
  });

  it.each(BUILT_IN_WORLDS)("copy the %s world with words that can still be saved", (id) => {
    expect(run("worlds.clone", { id })).toMatchObject({ ok: true });
    const [world] = listOwnWorlds(context.db);
    const kinds = world ? listKinds(context.db, world.id) : [];
    expect(kinds.map(({ name }) => name)).toEqual(
      kindsOf(WORLDS[id]).map((kind) => kindWords(WORLDS[id], kind).name),
    );
    expect(run("worlds.update", { ...world })).toMatchObject({ ok: true });
    for (const kind of kinds) {
      expect(run("worlds.updateKind", { ...kind })).toMatchObject({ ok: true });
    }
  });

  it("copy their own, and give each copy a free name", () => {
    const { worldId } = makeWorld();
    const [source] = listOwnWorlds(context.db);
    const [kind] = source ? listKinds(context.db, source.id) : [];
    if (kind) {
      setKindPicture(context.db, kind.id, PICTURE);
    }
    run("worlds.clone", { id: worldId });
    run("worlds.clone", { id: worldId });
    const worlds = listOwnWorlds(context.db);
    expect(worlds.map(({ name }) => name)).toEqual(["Ink", "Ink copy", "Ink copy 2"]);
    const copy = worlds[1];
    expect(copy && listKinds(context.db, copy.id)).toMatchObject([
      { clothes: ELF.clothes, name: "Elf", picture: PICTURE },
    ]);
    expect(run("worlds.clone", { id: worldId, name: "ink" })).toMatchObject({ ok: false });
  });

  it("copy the outfit pictures of the app, where it has them", () => {
    context = { ...context, copyOutfit: () => PICTURE };
    run("worlds.clone", { id: "anime" });
    const [world] = listOwnWorlds(context.db);
    expect(
      world && listKinds(context.db, world.id).map(({ name, picture }) => [name, picture]),
    ).toEqual([
      ["Woman", PICTURE],
      ["Man", PICTURE],
      ["Girl", PICTURE],
      ["Boy", PICTURE],
      ["Demon", PICTURE],
    ]);
  });
});
