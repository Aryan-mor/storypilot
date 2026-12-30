import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { openDatabase, type Database } from "../database";
import { insertEpisode } from "../episodes/query";
import { pictureNameSchema } from "../pictures/picture-name";
import { insertProject } from "../projects/query";
import { insertStory } from "../stories/query";
import type { StoryId } from "../stories/story-id";
import {
  approveEpisodeCover,
  failCover,
  findApprovedCover,
  findEpisodeCover,
  listEpisodeCovers,
  saveCoverBackground,
  saveGeneratedBackground,
  saveRenderedCover,
  setCoverTexts,
  startCoverGeneration,
} from "./query";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../migrations");
const BACKGROUND = pictureNameSchema.parse("11111111-1111-1111-1111-111111111111.png");
const COVER = pictureNameSchema.parse("22222222-2222-2222-2222-222222222222.png");

let db: Database;
let storyId: StoryId;

beforeEach(() => {
  db = openDatabase(":memory:", MIGRATIONS);
  storyId = insertStory(db, insertProject(db, "Shop").id, "Letter").id;
});

describe("episode covers", () => {
  it("has none until a background is uploaded or generated", () => {
    const { id: episodeId } = insertEpisode(db, storyId);
    expect(listEpisodeCovers(db, episodeId)).toEqual([]);
    saveCoverBackground(db, episodeId, "en", { picture: BACKGROUND, source: "upload" });
    expect(findEpisodeCover(db, episodeId, "en")).toMatchObject({
      approvedAt: null,
      backgroundPicture: BACKGROUND,
      backgroundSource: "upload",
      cover: null,
      status: "idle",
    });
  });

  it("tracks a generation that is working, then failed, then saved", () => {
    const { id: episodeId } = insertEpisode(db, storyId);
    startCoverGeneration(db, episodeId, "en", "A prompt");
    expect(findEpisodeCover(db, episodeId, "en")).toMatchObject({
      problem: null,
      prompt: "A prompt",
      status: "working",
    });
    failCover(db, episodeId, "en", "The service refused");
    expect(findEpisodeCover(db, episodeId, "en")).toMatchObject({
      problem: "The service refused",
      status: "failed",
    });
    saveGeneratedBackground(db, episodeId, "en", BACKGROUND);
    expect(findEpisodeCover(db, episodeId, "en")).toMatchObject({
      backgroundPicture: BACKGROUND,
      backgroundSource: "generated",
      problem: null,
      status: "idle",
    });
  });

  it("withdraws the approval when the background or a text changes, and keeps the other language", () => {
    const { id: episodeId } = insertEpisode(db, storyId);
    saveCoverBackground(db, episodeId, "en", { picture: BACKGROUND, source: "upload" });
    saveRenderedCover(db, episodeId, "en", COVER);
    expect(approveEpisodeCover(db, episodeId, "en")).toBe(true);
    expect(findEpisodeCover(db, episodeId, "en")?.approvedAt).not.toBeNull();

    setCoverTexts(db, episodeId, "en", { title: "New title" });
    expect(findEpisodeCover(db, episodeId, "en")).toMatchObject({
      approvedAt: null,
      cover: null,
      title: "New title",
    });
    expect(findEpisodeCover(db, episodeId, "fa")).toBeUndefined();
  });

  it("cannot approve a cover that was never rendered", () => {
    const { id: episodeId } = insertEpisode(db, storyId);
    saveCoverBackground(db, episodeId, "en", { picture: BACKGROUND, source: "upload" });
    expect(approveEpisodeCover(db, episodeId, "en")).toBe(false);
  });
});

describe("findApprovedCover", () => {
  it("is undefined without a row, before approval, and after a change withdraws it", () => {
    const { id: episodeId } = insertEpisode(db, storyId);
    expect(findApprovedCover(db, episodeId, "en")).toBeUndefined();

    saveCoverBackground(db, episodeId, "en", { picture: BACKGROUND, source: "upload" });
    saveRenderedCover(db, episodeId, "en", COVER);
    expect(findApprovedCover(db, episodeId, "en")).toBeUndefined();

    approveEpisodeCover(db, episodeId, "en");
    expect(findApprovedCover(db, episodeId, "en")).toBe(COVER);

    setCoverTexts(db, episodeId, "en", { title: "New title" });
    expect(findApprovedCover(db, episodeId, "en")).toBeUndefined();
  });
});
