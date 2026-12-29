import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listCast, listCharacters } from "@packages/db/characters/query";
import { closeDatabase, openDatabase } from "@packages/db/database";
import { insertEpisode } from "@packages/db/episodes/query";
import { listPlaces } from "@packages/db/places/query";
import { insertProject } from "@packages/db/projects/query";
import { insertStory, listStories } from "@packages/db/stories/query";
import { runCommand } from "../commands";
import type { CoreContext } from "../define-command";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");
const PERSON = { description: "Tall", kind: "woman", name: "Mina" };
const DEMON = { description: "Red skin", kind: "demon", name: "Azar" };
const TWO_WORLDS =
  "This would be in two worlds, Real and Anime. Leave world out, or use what belongs to one world";

let context: CoreContext;

beforeEach(() => {
  context = { db: openDatabase(":memory:", MIGRATIONS) };
});

afterEach(() => {
  closeDatabase(context.db);
});

const run = (name: string, input: object = {}): unknown => runCommand(context, name, input);

const animeEpisode = () => {
  const { id: projectId } = insertProject(context.db, "Shop");
  const story = insertStory(context.db, projectId, "Letter", "anime");
  return insertEpisode(context.db, story.id);
};

describe("worlds", () => {
  it("are listed with their kinds", () => {
    const kinds = (...ids: string[]) => ids.map((id) => expect.objectContaining({ id }) as unknown);
    expect(run("worlds.list")).toMatchObject({
      ok: true,
      value: [
        { id: "real", kinds: kinds("woman", "man", "girl", "boy"), name: "Real" },
        { id: "anime", kinds: kinds("woman", "man", "girl", "boy", "demon"), name: "Anime" },
        {
          id: "webtoon",
          kinds: kinds("woman", "man", "girl", "boy"),
          name: "Animation: Semi-realistic Webtoon",
        },
      ],
    });
  });

  it("make new things real when nothing says otherwise", () => {
    const { id: projectId } = insertProject(context.db, "Shop");
    run("stories.create", { projectId, title: "Letter" });
    run("characters.create", PERSON);
    run("places.create", { description: "Small", name: "bakery" });
    for (const saved of [listStories, listCharacters, listPlaces]) {
      expect(saved(context.db)).toMatchObject([{ world: "real" }]);
    }
  });

  it("come from the story for what is added to its episode", () => {
    const { id: episodeId } = animeEpisode();
    expect(run("characters.create", { ...DEMON, episodeId })).toMatchObject({ ok: true });
    expect(run("places.create", { description: "Dark", episodeId, name: "cave" })).toMatchObject({
      ok: true,
    });
    expect(listCharacters(context.db)).toMatchObject([{ kind: "demon", world: "anime" }]);
    expect(listPlaces(context.db)).toMatchObject([{ world: "anime" }]);
  });

  it("refuse a kind that they do not have", () => {
    const problem = "The Real world has no demon";
    expect(run("characters.create", DEMON)).toEqual({ ok: false, problem });
    expect(listCharacters(context.db)).toEqual([]);
    run("characters.create", PERSON);
    const [{ id } = { id: "" }] = listCharacters(context.db);
    expect(run("characters.update", { ...PERSON, id, kind: "demon" })).toEqual({
      ok: false,
      problem,
    });
    expect(listCharacters(context.db)).toMatchObject([{ kind: "woman" }]);
  });

  it("refuse a new item that would be in two of them", () => {
    const { id: episodeId } = animeEpisode();
    const problem = TWO_WORLDS;
    expect(run("characters.create", { ...PERSON, episodeId, world: "real" })).toEqual({
      ok: false,
      problem,
    });
    run("places.create", { description: "Small", name: "bakery" });
    const [{ id: changedFromId } = { id: "" }] = listPlaces(context.db);
    const changed = { changedFromId, description: "Burnt", name: "burnt bakery" };
    expect(run("places.create", { ...changed, episodeId })).toMatchObject({ ok: false });
    expect(run("places.create", { ...changed, world: "anime" })).toEqual({
      ok: false,
      problem: problem.replace("Real and Anime", "Anime and Real"),
    });
    expect(listCharacters(context.db)).toEqual([]);
    expect(listPlaces(context.db)).toHaveLength(1);
  });

  it("keep the place that changed in the world of the place before", () => {
    run("places.create", { description: "Small", name: "cave", world: "anime" });
    const [{ id: changedFromId } = { id: "" }] = listPlaces(context.db);
    run("places.create", { changedFromId, description: "Burnt", name: "burnt cave" });
    expect(listPlaces(context.db)).toMatchObject([{ world: "anime" }, { world: "anime" }]);
  });

  it("keep people and places of another world out of an episode", () => {
    const { id } = animeEpisode();
    run("characters.create", PERSON);
    run("places.create", { description: "Small", name: "bakery" });
    const characterIds = listCharacters(context.db).map((character) => character.id);
    const placeIds = listPlaces(context.db).map((place) => place.id);
    expect(run("episodes.chooseCharacters", { characterIds, id })).toEqual({
      ok: false,
      problem: '"Mina" belongs to the Real world, not to Anime',
    });
    expect(run("episodes.choosePlaces", { id, placeIds })).toEqual({
      ok: false,
      problem: '"bakery" belongs to the Real world, not to Anime',
    });
    expect(listCast(context.db, id)).toEqual([]);
    expect(run("places.list", { episodeId: id })).toEqual({ ok: true, value: [] });
  });
});
