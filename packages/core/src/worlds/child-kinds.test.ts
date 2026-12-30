import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listCharacters } from "@packages/db/characters/query";
import { closeDatabase, openDatabase } from "@packages/db/database";
import { listKinds, listOwnWorlds } from "@packages/db/worlds/query";
import { kindSchema } from "@packages/db/worlds/world-id";
import { BUILT_IN_WORLDS, type Kind } from "@packages/db/worlds/worlds";
import { MAX_PROMPT_LENGTH } from "@packages/pictures/picture-limits";
import { sheetPrompt } from "../characters/sheet-prompt";
import { runCommand } from "../commands";
import type { CoreContext } from "../define-command";
import type { CastMember } from "../scripts/cast";
import { changePrompt, writePrompt, type StoryBrief } from "../scripts/script-prompt";
import { shotPrompt } from "../storyboard/prompts";
import { checkChildWords } from "./child-safety";
import { mustFindWorld } from "./must-find-world";
import type { World } from "./world";
import { kindWords, WORLDS } from "./worlds";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");
const CHILDREN = ["girl", "boy"] as const;
const ADULT_WORDS = /adult|actor|A-pose|sports bra|torso|romance|glamour|lips/i;
const SCRIPT = { hook: "Gone", looks: [], options: [], places: [], question: "Who?", scenes: [] };

let context: CoreContext;

beforeEach(() => {
  context = { db: openDatabase(":memory:", MIGRATIONS) };
});

afterEach(() => {
  closeDatabase(context.db);
});

const run = (name: string, input: object = {}): unknown => runCommand(context, name, input);

const member = (world: World, kind: Kind, name: string): CastMember =>
  ({
    description: kindWords(world, kind).firstDescription,
    kind,
    looks: [],
    name,
  }) as unknown as CastMember;

const brief = (world: World, kind: Kind, idea = "The bread is gone."): StoryBrief => ({
  ending: "question",
  cast: new Map([["c1", member(world, kind, "Kim")]]),
  episodeNumber: 1,
  idea,
  language: "en",
  maxSeconds: 180,
  minSeconds: 60,
  places: new Map(),
  title: "Morning",
  world,
});

const shot = (world: World, picture = "Kim waters a plant.") =>
  shotPrompt({
    names: ["Kim", "Arman"],
    picture,
    place: "garden",
    subjects: ["child", "adult"],
    time: "noon",
    world,
  });

const picturePrompts = (world: World, kind: Kind): string[] => {
  const person = member(world, kind, "Kim");
  return [sheetPrompt(world, person), sheetPrompt(world, person, "A red raincoat"), shot(world)];
};

const expectChildSafe = (world: World, kind: Kind): void => {
  for (const prompt of picturePrompts(world, kind)) {
    checkChildWords(prompt);
    expect(prompt).not.toMatch(ADULT_WORDS);
    expect(prompt).toContain("fully dressed");
    expect(prompt).toContain("natural child proportions");
    expect(prompt.length).toBeLessThanOrEqual(MAX_PROMPT_LENGTH);
  }
  const [identity] = picturePrompts(world, kind);
  expect(identity).toContain(`wears exactly ${kindWords(world, kind).clothes}`);
  expect(identity).not.toContain("image 1");
  const asked = writePrompt(brief(world, kind), null);
  expect(asked).toContain("Each of these is a child: Kim.");
  expect(asked).not.toMatch(ADULT_WORDS);
  checkChildWords(asked, changePrompt(brief(world, kind), SCRIPT, "Shorter"));
};

describe("children in the worlds of the app", () => {
  it.each(BUILT_IN_WORLDS.flatMap((world) => CHILDREN.map((kind) => [world, kind] as const)))(
    "are dressed and childlike in every prompt of the %s world, %s",
    (world, kind) => {
      expectChildSafe(WORLDS[world], kind);
    },
  );

  it.each(BUILT_IN_WORLDS)("stay so in a copy of the %s world", (id) => {
    run("worlds.clone", { id });
    const [copy] = listOwnWorlds(context.db);
    const kinds = copy ? listKinds(context.db, copy.id) : [];
    const children = kinds.filter(({ subject }) => subject === "child");
    expect(children.map(({ name, picture }) => [name, picture])).toEqual([
      ["Girl", null],
      ["Boy", null],
    ]);
    const world = mustFindWorld(context.db, copy?.id ?? "real");
    for (const { id: kind } of children) {
      expectChildSafe(world, kind);
    }
  });

  it.each(["woman", "man"] as const)("leave the words of a %s as they were", (kind) => {
    const prompt = sheetPrompt(WORLDS.anime, member(WORLDS.anime, kind, "Kim"));
    expect(prompt).toContain("one adult character");
    expect(prompt).toContain("Relaxed neutral A-pose.");
  });

  it.each([
    "a red bikini",
    "only underwear",
    "a tight shirt",
    "a romantic dinner",
    "bare legs",
    "a glamorous look",
  ])("cannot be saved with %s", (words) => {
    const girl = { description: "8 years old", kind: "girl", name: "Kim" };
    expect(run("characters.create", { ...girl, description: words })).toMatchObject({ ok: false });
    expect(listCharacters(context.db)).toEqual([]);
    run("characters.create", girl);
    const [{ id } = { id: "" }] = listCharacters(context.db);
    expect(run("characters.update", { ...girl, description: words, id })).toMatchObject({
      ok: false,
    });
    expect(run("looks.create", { characterId: id, name: "New", outfit: words })).toMatchObject({
      ok: false,
    });
    expect(() => writePrompt(brief(WORLDS.real, kindSchema.parse("girl"), words), null)).toThrow(
      "Words about a child",
    );
  });

  it.each(["woman", "man"] as const)("keep the outfit of a %s out of the script prompt", (kind) => {
    const story = brief(WORLDS.real, kindSchema.parse("girl"));
    const cast = new Map([...story.cast, ["c2", member(WORLDS.real, kind, "Arman")]]);
    const asked = writePrompt({ ...story, cast }, null);
    checkChildWords(asked);
    expect(asked).toContain("give them a new look with everyday clothes");
  });

  it("do not change what an adult can be saved with", () => {
    const woman = { description: "A glamorous woman, 30", kind: "woman", name: "Mina" };
    expect(run("characters.create", woman)).toMatchObject({ ok: true });
  });
});
