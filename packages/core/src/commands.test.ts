import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listLooks } from "@packages/db/characters/look-query";
import { listCast, listCharacters, listProjectsOf } from "@packages/db/characters/query";
import { closeDatabase, openDatabase } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { insertEpisode } from "@packages/db/episodes/query";
import { insertProject } from "@packages/db/projects/query";
import { insertStory, listStories } from "@packages/db/stories/query";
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
    expect(runCommand(context, "projects.delete", { id: project.id })).toEqual({
      ok: false,
      problem: "Delete the stories of this project first",
    });
    runCommand(context, "stories.delete", { id: story?.id });
    expect(runCommand(context, "projects.delete", { id: project.id })).toMatchObject({ ok: true });
    expect(names()).toEqual({ ok: true, value: [] });
  });

  describe("characters", () => {
    const text = { description: "Tall", name: "Mina" };
    const addCharacter = (episodeId?: EpisodeId) => {
      const input = { ...text, episodeId, outfit: "A coat" };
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
      const saved = { ...text, looks: [{ name: "Main", outfit: "A coat" }] };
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

    it("can lose every look but the first one", () => {
      const { id: characterId } = addCharacter();
      const look = { characterId, name: "Hurt", outfit: "An arm in a cast" };
      expect(runCommand(context, "looks.create", look)).toMatchObject({ ok: true, value: look });
      const [first, second] = listLooks(context.db, characterId);
      expect(runCommand(context, "looks.delete", { id: first?.id })).toMatchObject({ ok: false });
      expect(runCommand(context, "looks.delete", { id: second?.id })).toMatchObject({ ok: true });
      expect(listLooks(context.db, characterId)).toEqual([first]);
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
    const id = second.ok && second.value && "id" in second.value ? second.value.id : undefined;
    expect(runCommand(context, "episodes.delete", { id })).toMatchObject({ ok: true });
    expect(listed()).toMatchObject({ value: [{ number: 1 }] });
    expect(listStories(context.db)).toHaveLength(1);
    expect(runCommand(context, "episodes.create", { storyId: MISSING_ID })).toEqual({
      ok: false,
      problem: "This story no longer exists",
    });
  });

  it("explains that the project of a new story is gone", () => {
    expect(runCommand(context, "stories.create", { projectId: MISSING_ID, title: "New" })).toEqual({
      ok: false,
      problem: "This project no longer exists",
    });
  });
});
