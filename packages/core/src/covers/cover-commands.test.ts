import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, openDatabase } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { insertEpisode } from "@packages/db/episodes/query";
import { insertProject } from "@packages/db/projects/query";
import { insertStory } from "@packages/db/stories/query";
import { runCommand } from "../commands";
import type { CoreContext } from "../define-command";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");

let context: CoreContext;
let episodeId: EpisodeId;

beforeEach(() => {
  const db = openDatabase(":memory:", MIGRATIONS);
  context = { db };
  const story = insertStory(db, insertProject(db, "Shop").id, "Letter", undefined, {
    languages: ["en", "fa"],
    originalLanguage: "en",
  });
  insertEpisode(db, story.id);
  episodeId = insertEpisode(db, story.id).id;
});

afterEach(() => {
  closeDatabase(context.db);
});

const FACE = "A woman in shock, tears, in a dark hall. No text in the picture.";

describe("cover plan", () => {
  it("starts empty with the template of the series and a badge from the episode number", () => {
    expect(runCommand(context, "covers.get", { episodeId })).toMatchObject({
      ok: true,
      value: {
        covers: [],
        defaultBadge: "Ep 2",
        missingLanguages: ["en", "fa"],
        template: {
          canvas: { height: 1920, width: 1080 },
          safeZone: { height: 1080, width: 1080 },
        },
      },
    });
  });

  it("saves a headline for each language and replaces one that is saved again", () => {
    runCommand(context, "covers.save", {
      episodeId,
      headline: "She came back for him",
      imagePrompt: FACE,
    });
    runCommand(context, "covers.save", {
      episodeId,
      headline: "او دوباره برگشت",
      imagePrompt: FACE,
      language: "fa",
    });
    runCommand(context, "covers.save", {
      badge: "Part 2",
      episodeId,
      headline: "She did not leave",
      imagePrompt: FACE,
    });
    expect(runCommand(context, "covers.get", { episodeId })).toMatchObject({
      ok: true,
      value: {
        covers: [
          { badge: "Part 2", headline: "She did not leave", language: "en" },
          { badge: "Ep 2", headline: "او دوباره برگشت", language: "fa" },
        ],
        missingLanguages: [],
      },
    });
  });

  it.each([
    ["two words", "Too short"],
    ["seven words", "one two three four five six seven"],
  ])("refuses a headline of %s", (_case, headline) => {
    expect(runCommand(context, "covers.save", { episodeId, headline, imagePrompt: FACE })).toEqual({
      ok: false,
      problem: "Use 3 to 6 words for the headline",
    });
  });

  it("refuses a language that the story does not use", () => {
    expect(
      runCommand(context, "covers.save", {
        episodeId,
        headline: "one two three",
        imagePrompt: FACE,
        language: "de",
      }),
    ).toEqual({ ok: false, problem: "This story does not use German" });
  });
});
