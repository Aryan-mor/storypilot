import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { describeEpisode, insertEpisode } from "@packages/db/episodes/query";
import { insertProject } from "@packages/db/projects/query";
import { saveScript } from "@packages/db/scripts/query";
import { saveScriptVersion } from "@packages/db/scripts/version-query";
import { insertStory } from "@packages/db/stories/query";
import type { StoryId } from "@packages/db/stories/story-id";
import {
  defaultCoverTexts,
  defaultEpisodeLabel,
  resolveCoverTexts,
  suggestedHook,
} from "./cover-texts";
import { toPersianDigits } from "./persian-digits";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");

let db: Database;
let episodeId: EpisodeId;
let storyId: StoryId;

beforeEach(() => {
  db = openDatabase(":memory:", MIGRATIONS);
  storyId = insertStory(db, insertProject(db, "Shop").id, "The Letter").id;
  episodeId = insertEpisode(db, storyId).id;
  describeEpisode(db, episodeId, { idea: "A letter arrives", language: "en" });
});

afterEach(() => {
  closeDatabase(db);
});

describe("toPersianDigits", () => {
  it("writes a number with Persian digits", () => {
    expect(toPersianDigits(1)).toBe("۱");
    expect(toPersianDigits(12)).toBe("۱۲");
    expect(toPersianDigits(1_923)).toBe("۱۹۲۳");
  });
});

describe("defaultEpisodeLabel", () => {
  it("says it in English with ordinary digits", () => {
    expect(defaultEpisodeLabel("en", 1)).toBe("Episode 1");
    expect(defaultEpisodeLabel("en", 12)).toBe("Episode 12");
  });

  it("says it in Persian with Persian digits", () => {
    expect(defaultEpisodeLabel("fa", 1)).toBe("قسمت ۱");
    expect(defaultEpisodeLabel("fa", 12)).toBe("قسمت ۱۲");
  });
});

describe("suggestedHook", () => {
  it("is empty without a script", () => {
    expect(suggestedHook(db, episodeId, "en")).toBe("");
  });

  it("is the script's own hook in the episode's language", () => {
    saveScript(db, episodeId, {
      hook: "A storm is coming",
      looks: [],
      options: [],
      places: [],
      question: "",
      scenes: [],
    });

    expect(suggestedHook(db, episodeId, "en")).toBe("A storm is coming");
    expect(suggestedHook(db, episodeId, "fa")).toBe("");
  });

  it("is the overlay hook of another language, once it is written", () => {
    saveScript(db, episodeId, {
      hook: "A storm is coming",
      looks: [],
      options: [],
      places: [],
      question: "",
      scenes: [],
    });
    saveScriptVersion(db, episodeId, "fa", {
      hook: "طوفانی در راه است",
      lines: [],
      options: [],
      question: "",
    });

    expect(suggestedHook(db, episodeId, "fa")).toBe("طوفانی در راه است");
  });
});

describe("defaultCoverTexts", () => {
  it("takes the title from the story and the label from the episode's number", () => {
    const texts = defaultCoverTexts(db, episodeId, "en");
    expect(texts).toEqual({ episodeLabel: "Episode 1", hook: "", title: "The Letter" });
  });
});

describe("resolveCoverTexts", () => {
  it("keeps a saved text and falls back to the default for the others", () => {
    const saved = { episodeLabel: "Premiere", hook: null, title: null };
    expect(resolveCoverTexts(db, episodeId, "en", saved)).toEqual({
      episodeLabel: "Premiere",
      hook: "",
      title: "The Letter",
    });
  });
});
