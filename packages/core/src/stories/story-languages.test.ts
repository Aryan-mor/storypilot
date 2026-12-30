import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { insertEpisode } from "@packages/db/episodes/query";
import { insertProject } from "@packages/db/projects/query";
import { findScript } from "@packages/db/scripts/query";
import { findScriptVersion, saveScriptVersion } from "@packages/db/scripts/version-query";
import { listStories } from "@packages/db/stories/query";
import type { StoryLanguages } from "@packages/db/stories/table";
import { runCommand } from "../commands";
import { readCast } from "../scripts/cast";
import { keepScript } from "../scripts/keep-script";
import { resolveLooks } from "../scripts/known-looks";
import { readKnownPlaces, resolvePlaces } from "../scripts/known-places";
import { approveEpisodeScript } from "../scripts/write-script";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");

let db: Database;

beforeEach(() => {
  db = openDatabase(":memory:", MIGRATIONS);
});

afterEach(() => {
  closeDatabase(db);
});

const SCRIPT = {
  hook: "A letter",
  looks: [],
  options: ["Open it", "Burn it"],
  places: [{ description: "A small bakery", name: "bakery" }],
  question: "What now?",
  scenes: [
    {
      place: "bakery",
      shots: [
        {
          characters: [],
          lines: [{ speaker: null, style: "calm", text: "A letter came." }],
          motion: "static" as const,
          picture: "A door",
        },
      ],
      time: "dawn",
    },
  ],
};

const saveSource = (episodeId: EpisodeId): void => {
  const resolved = resolveLooks(
    readCast(db, episodeId),
    resolvePlaces(readKnownPlaces(db, episodeId), SCRIPT),
  );
  keepScript(db, episodeId, { idea: "A letter" }, resolved);
  const id = findScript(db, episodeId)?.id;
  if (id) {
    approveEpisodeScript(db, episodeId, id);
  }
};

const saveVersion = (episodeId: EpisodeId, language: "de" | "fa" | "tr", hook: string): void => {
  const shotId = findScript(db, episodeId)?.scenes[0]?.shots[0]?.id;
  if (!shotId) {
    throw new Error("No shot");
  }
  saveScriptVersion(db, episodeId, language, {
    hook,
    lines: [{ position: 0, shotId, style: "calm", text: hook }],
    options: ["A", "B"],
    question: "Now?",
  });
};

const createStory = (title: string, chosen: StoryLanguages) => {
  const project = insertProject(db, "Shop");
  expect(
    runCommand({ db }, "stories.create", {
      languages: [...chosen.languages],
      originalLanguage: chosen.originalLanguage,
      projectId: project.id,
      title,
    }),
  ).toMatchObject({ ok: true, value: chosen });
  const story = listStories(db, project.id)[0];
  if (!story) {
    throw new Error("No story");
  }
  return story;
};

it("keeps a one-language story on its original and rejects every other language", () => {
  const story = createStory("Only English", { languages: ["en"], originalLanguage: "en" });
  const episode = insertEpisode(db, story.id);
  expect(episode.language).toBe("en");
  saveSource(episode.id);
  expect(
    runCommand({ db }, "scripts.getVersion", { episodeId: episode.id, language: "fa" }),
  ).toEqual({ ok: false, problem: "This story does not use Persian" });
  expect(
    runCommand({ db }, "scripts.saveVersion", {
      episodeId: episode.id,
      hook: "Ein Brief",
      language: "de",
      lines: [
        {
          position: 0,
          shotId: findScript(db, episode.id)?.scenes[0]?.shots[0]?.id,
          style: "calm",
          text: "Hallo",
        },
      ],
    }),
  ).toMatchObject({ ok: false, problem: "This story does not use German" });
});

it("lets a four-language story keep a version in each extra language", () => {
  const story = createStory("Four", {
    languages: ["en", "fa", "de", "tr"],
    originalLanguage: "en",
  });
  expect(runCommand({ db }, "stories.list", { projectId: story.projectId })).toMatchObject({
    ok: true,
    value: [{ languages: ["en", "fa", "de", "tr"], originalLanguage: "en" }],
  });
  const episode = insertEpisode(db, story.id);
  saveSource(episode.id);
  saveVersion(episode.id, "fa", "یک نامه");
  saveVersion(episode.id, "de", "Ein Brief");
  saveVersion(episode.id, "tr", "Bir mektup");
  expect(findScriptVersion(db, episode.id, "fa")?.hook).toBe("یک نامه");
  expect(findScriptVersion(db, episode.id, "de")?.hook).toBe("Ein Brief");
  expect(findScriptVersion(db, episode.id, "tr")?.hook).toBe("Bir mektup");
  expect(runCommand({ db }, "voice.get", { episodeId: episode.id, language: "tr" })).toMatchObject({
    ok: true,
  });
});

it("refuses to remove a language that already has work, and allows one that does not", () => {
  const story = createStory("Letter", {
    languages: ["en", "fa", "de"],
    originalLanguage: "en",
  });
  const episode = insertEpisode(db, story.id);
  saveSource(episode.id);
  saveVersion(episode.id, "fa", "یک نامه");
  expect(
    runCommand({ db }, "stories.setLanguages", {
      id: story.id,
      languages: ["en", "de"],
      originalLanguage: "en",
    }),
  ).toEqual({ ok: false, problem: "A language that already has work cannot be removed" });
  expect(
    runCommand({ db }, "stories.setLanguages", {
      id: story.id,
      languages: ["en", "fa"],
      originalLanguage: "en",
    }),
  ).toMatchObject({ ok: true, value: { languages: ["en", "fa"] } });
  expect(
    runCommand({ db }, "stories.setLanguages", {
      id: story.id,
      languages: ["fa", "en"],
      originalLanguage: "fa",
    }),
  ).toEqual({
    ok: false,
    problem: "The original language cannot change once an episode has a script",
  });
});

it("lets a story without an original be listed and opened, and choose its original", () => {
  const story = createStory("Mixed", { languages: ["en", "fa"], originalLanguage: "en" });
  const episode = insertEpisode(db, story.id);
  saveSource(episode.id);
  db.$client.prepare("UPDATE stories SET original_language = NULL WHERE id = ?").run(story.id);
  expect(runCommand({ db }, "stories.list", {})).toMatchObject({
    ok: true,
    value: [{ originalLanguage: null, title: "Mixed" }],
  });
  expect(runCommand({ db }, "voice.get", { episodeId: episode.id })).toMatchObject({ ok: true });
  expect(
    runCommand({ db }, "scripts.save", { episodeId: episode.id, idea: "A letter", script: SCRIPT }),
  ).toEqual({
    ok: false,
    problem:
      "The episodes of this story do not agree on one original language. Choose it in the story's languages first",
  });
  expect(
    runCommand({ db }, "stories.setLanguages", {
      id: story.id,
      languages: ["fa", "en"],
      originalLanguage: "fa",
    }),
  ).toMatchObject({ ok: true, value: { languages: ["fa", "en"], originalLanguage: "fa" } });
  expect(runCommand({ db }, "stories.list", {})).toMatchObject({
    ok: true,
    value: [{ originalLanguage: "fa" }],
  });
});
