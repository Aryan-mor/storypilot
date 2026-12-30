import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listLooks } from "@packages/db/characters/look-query";
import { listCast, listCharacters, listProjectsOf } from "@packages/db/characters/query";
import { closeDatabase, openDatabase } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { insertEpisode } from "@packages/db/episodes/query";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import { listPlaces } from "@packages/db/places/query";
import { insertProject } from "@packages/db/projects/query";
import { insertStory, listStories } from "@packages/db/stories/query";
import { saveEpisodePicture } from "@packages/db/storyboard/query";
import { runCommand } from "./commands";
import type { CoreContext } from "./define-command";
import { MAX_PROJECT_NAME_LENGTH } from "./projects/project-limits";

const MISSING_ID = "0b9f4d5e-3c1a-4c57-9f0e-2d7b8a6c5e41";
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
      { id: MISSING_ID, name: "New" },
      "This project no longer exists",
    ],
  ])("explains %s and changes nothing", (_case, name, input, problem) => {
    expect(runCommand(context, name, input)).toEqual({ ok: false, problem });
    expect(names()).toEqual({ ok: true, value: [] });
  });

  it("creates and renames a story, and keeps its project until the story is gone", () => {
    const project = insertProject(context.db, "Bookshop");
    const created = runCommand(context, "stories.create", {
      projectId: project.id,
      title: " Late letter ",
    });
    expect(created).toMatchObject({ ok: true, value: { title: "Late letter" } });
    const [story] = listStories(context.db);
    expect(runCommand(context, "stories.rename", { id: story?.id, title: "Letter" })).toMatchObject(
      { ok: true, value: { title: "Letter" } },
    );
    expect(created).toMatchObject({ ok: true, value: { maxSeconds: 180, minSeconds: 60 } });
    expect(runCommand(context, "stories.get", { id: story?.id })).toMatchObject({
      ok: true,
      value: { maxSeconds: 180, minSeconds: 60, title: "Letter" },
    });
    expect(
      runCommand(context, "stories.setLength", { id: story?.id, minSeconds: 45 }),
    ).toMatchObject({ ok: true, value: { maxSeconds: 180, minSeconds: 45 } });
    expect(
      runCommand(context, "stories.setLength", { id: story?.id, maxSeconds: 90 }),
    ).toMatchObject({ ok: true, value: { maxSeconds: 90, minSeconds: 45 } });
    expect(
      runCommand(context, "stories.setLength", { id: story?.id, maxSeconds: 40, minSeconds: 50 }),
    ).toEqual({ ok: false, problem: "The minimum must be less than the maximum" });
    expect(runCommand(context, "stories.get", { id: story?.id })).toMatchObject({
      ok: true,
      value: { maxSeconds: 90, minSeconds: 45 },
    });
    expect(runCommand(context, "projects.delete", { id: project.id })).toEqual({
      ok: false,
      problem: "Delete the stories of this project first",
    });
    runCommand(context, "stories.delete", { id: story?.id });
    expect(runCommand(context, "projects.delete", { id: project.id })).toMatchObject({ ok: true });
    expect(names()).toEqual({ ok: true, value: [] });
  });

  describe("characters", () => {
    const text = { description: "Tall", kind: "woman", name: "Mina" };
    const addCharacter = (episodeId?: EpisodeId) => {
      const input = { ...text, episodeId };
      expect(runCommand(context, "characters.create", input)).toMatchObject({ ok: true });
      const character = listCharacters(context.db).at(-1);
      if (!character) {
        throw new Error("No character was saved");
      }
      return character;
    };
    const newEpisode = () => {
      const { id: projectId } = insertProject(context.db, "Shop");
      const story = insertStory(context.db, projectId, "Letter");
      return { episode: insertEpisode(context.db, story.id), projectId, story };
    };
    const castOf = (episodeId: EpisodeId) => listCast(context.db, episodeId).map(({ id }) => id);

    it("stay in the library when a story that uses them is deleted", () => {
      const { episode, projectId, story } = newEpisode();
      const { id } = addCharacter(episode.id);
      const listed = (input: object): unknown => runCommand(context, "characters.list", input);
      const saved = { ...text, looks: [] };
      expect(listed({ episodeId: episode.id })).toMatchObject({
        value: [{ ...saved, id, projectIds: [projectId] }],
      });
      runCommand(context, "stories.delete", { id: story.id });
      expect(listed({ episodeId: episode.id })).toEqual({ ok: true, value: [] });
      expect(listed({})).toMatchObject({ value: [saved] });
    });

    it("go on to the next episode, and a new one joins the project too", () => {
      const { episode, projectId, story } = newEpisode();
      const mina = addCharacter(episode.id);
      const sam = addCharacter();
      const second = insertEpisode(context.db, story.id);
      expect(castOf(second.id)).toEqual([mina.id]);

      const choice = { characterIds: [sam.id, sam.id], id: second.id };
      expect(runCommand(context, "episodes.chooseCharacters", choice)).toMatchObject({ ok: true });
      expect([castOf(episode.id), castOf(second.id)]).toEqual([[mina.id], [sam.id]]);
      expect(listProjectsOf(context.db, sam.id)).toEqual([projectId]);
    });

    it("stay in an episode when its project stops using them", () => {
      const { episode, projectId } = newEpisode();
      const { id } = addCharacter(episode.id);
      const none = { characterIds: [], id: projectId };
      expect(runCommand(context, "projects.chooseCharacters", none)).toMatchObject({ ok: true });
      expect(listProjectsOf(context.db, id)).toEqual([]);
      expect(castOf(episode.id)).toEqual([id]);
      const missing = { characterIds: [MISSING_ID], id: projectId };
      expect(runCommand(context, "projects.chooseCharacters", missing)).toEqual({
        ok: false,
        problem: "This character no longer exists",
      });
    });

    it("can get looks, which can all be deleted again", () => {
      const { id: characterId } = addCharacter();
      const look = { characterId, name: "Hurt", outfit: "An arm in a cast" };
      expect(runCommand(context, "looks.create", look)).toMatchObject({ ok: true, value: look });
      expect(runCommand(context, "looks.create", look)).toMatchObject({ ok: false });
      const [first] = listLooks(context.db, characterId);
      expect(runCommand(context, "looks.delete", { id: first?.id })).toMatchObject({ ok: true });
      expect(listLooks(context.db, characterId)).toEqual([]);
    });
  });

  describe("places", () => {
    const run = (name: string, input: object): unknown => runCommand(context, name, input);
    const addPlace = (name: string, more: object = {}) => {
      expect(run("places.create", { description: "Small", name, ...more })).toMatchObject({
        ok: true,
      });
      const place = listPlaces(context.db).at(-1);
      if (!place) {
        throw new Error("No place was saved");
      }
      return place;
    };

    it("go on to the next episode, and a new one joins the project too", () => {
      const { id: projectId } = insertProject(context.db, "Shop");
      const story = insertStory(context.db, projectId, "Letter");
      const first = insertEpisode(context.db, story.id);
      const bakery = addPlace("bakery", { episodeId: first.id });
      const street = addPlace("street");
      const second = insertEpisode(context.db, story.id);
      const choice = { id: second.id, placeIds: [street.id] };
      expect(run("places.list", { episodeId: second.id })).toMatchObject({
        value: [{ id: bakery.id, projectIds: [projectId] }],
      });
      expect(run("episodes.choosePlaces", choice)).toMatchObject({ ok: true });
      expect(run("places.list", { episodeId: second.id })).toMatchObject({
        value: [{ id: street.id, projectIds: [projectId] }],
      });
      expect(run("projects.choosePlaces", { id: projectId, placeIds: [] })).toMatchObject({
        ok: true,
      });
      expect(run("places.list", {})).toMatchObject({
        value: [{ projectIds: [] }, { projectIds: [] }],
      });
    });

    it("can be deleted while chosen, and a deleted project leaves them", () => {
      const { id: projectId } = insertProject(context.db, "Shop");
      const story = insertStory(context.db, projectId, "Letter");
      const episode = insertEpisode(context.db, story.id);
      const bakery = addPlace("bakery", { episodeId: episode.id });
      const street = addPlace("street", { episodeId: episode.id });
      expect(run("places.delete", { id: bakery.id })).toMatchObject({ ok: true });
      expect(run("places.list", { episodeId: episode.id })).toMatchObject({
        value: [{ id: street.id }],
      });
      expect(run("stories.delete", { id: story.id })).toMatchObject({ ok: true });
      expect(run("projects.delete", { id: projectId })).toMatchObject({ ok: true });
      expect(run("places.list", {})).toMatchObject({ value: [{ id: street.id, projectIds: [] }] });
    });

    it("have different names, and one that another changed from stays", () => {
      const bakery = addPlace("bakery");
      const burnt = addPlace("burnt bakery", { changedFromId: bakery.id });
      const taken = { ok: false, problem: 'There is already a place with the name "bakery"' };
      expect(run("places.create", { description: "Big", name: "bakery" })).toEqual(taken);
      const renamed = { description: "Black", id: burnt.id, name: "bakery" };
      expect(run("places.update", renamed)).toEqual(taken);
      expect(run("places.update", { ...renamed, name: "burnt bakery" })).toMatchObject({
        ok: true,
        value: {
          changedFrom: "bakery",
          waitingFor: 'Approve the picture of the place "bakery" first',
        },
      });
      expect(run("places.delete", { id: bakery.id })).toMatchObject({ ok: false });
      expect(run("places.delete", { id: burnt.id })).toMatchObject({ ok: true });
      expect(run("places.delete", { id: bakery.id })).toMatchObject({ ok: true });
    });
  });

  it("starts a story with its first episode and deletes one without its story", () => {
    const { id: projectId } = insertProject(context.db, "Shop");
    runCommand(context, "stories.create", { projectId, title: "Letter" });
    const [story] = listStories(context.db);
    const listed = () => runCommand(context, "episodes.list", { storyId: story?.id });
    expect(listed()).toMatchObject({ value: [{ idea: null, number: 1 }] });
    const second = runCommand(context, "episodes.create", { storyId: story?.id });
    expect(second).toMatchObject({ ok: true, value: { number: 2 } });
    const id =
      second.ok && typeof second.value === "object" && second.value !== null && "id" in second.value
        ? second.value.id
        : undefined;
    expect(runCommand(context, "episodes.delete", { id })).toMatchObject({ ok: true });
    expect(listed()).toMatchObject({ value: [{ number: 1 }] });
    expect(listStories(context.db)).toHaveLength(1);
    expect(runCommand(context, "episodes.create", { storyId: MISSING_ID })).toEqual({
      ok: false,
      problem: "This story no longer exists",
    });
  });

  it("shows on a story and its episodes the first picture drawn in the earliest episode", () => {
    const { id: projectId } = insertProject(context.db, "Shop");
    const story = insertStory(context.db, projectId, "Letter");
    const [first, second] = [
      insertEpisode(context.db, story.id),
      insertEpisode(context.db, story.id),
    ];
    const picture = (digit: string) => pictureNameSchema.parse(`${digit.repeat(36)}.png`);
    const listed = () => runCommand(context, "stories.list", {});
    expect(listed()).toMatchObject({ value: [{ cover: null, episodeCount: 2 }] });

    saveEpisodePicture(context.db, second.id, "shot:1", picture("a"));
    expect(listed()).toMatchObject({ value: [{ cover: picture("a") }] });

    saveEpisodePicture(context.db, first.id, "shot:1", picture("b"));
    saveEpisodePicture(context.db, first.id, "shot:2", picture("c"));
    expect(listed()).toMatchObject({ value: [{ cover: picture("b") }] });
    expect(runCommand(context, "episodes.list", { storyId: story.id })).toMatchObject({
      value: [{ cover: picture("b") }, { cover: picture("a") }],
    });
  });

  it("explains that the project of a new story is gone", () => {
    expect(runCommand(context, "stories.create", { projectId: MISSING_ID, title: "New" })).toEqual({
      ok: false,
      problem: "This project no longer exists",
    });
  });
});
