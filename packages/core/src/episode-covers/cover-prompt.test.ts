import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { approveIdentity, insertCharacter, saveIdentity } from "@packages/db/characters/query";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { chooseCast, insertEpisode } from "@packages/db/episodes/query";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import { insertProject } from "@packages/db/projects/query";
import { insertStory } from "@packages/db/stories/query";
import { NO_TEXT_LINE } from "../storyboard/prompts";
import { coverPrompt, coverReferences, NO_COVER_TEXT_LINE } from "./cover-prompt";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");
const PICTURE = pictureNameSchema.parse("11111111-1111-1111-1111-111111111111.png");

let db: Database;
let episodeId: EpisodeId;

beforeEach(() => {
  db = openDatabase(":memory:", MIGRATIONS);
  episodeId = insertEpisode(db, insertStory(db, insertProject(db, "Shop").id, "The Letter").id).id;
});

afterEach(() => {
  closeDatabase(db);
});

describe("coverReferences", () => {
  it("is empty without an approved character or place picture", () => {
    expect(coverReferences(db, episodeId)).toEqual([]);
  });

  it("is the approved identity picture of a character of the cast", () => {
    const mina = insertCharacter(db, { description: "A clerk", name: "Mina" });
    chooseCast(db, episodeId, [mina.id]);
    saveIdentity(db, mina.id, PICTURE);
    approveIdentity(db, mina.id, PICTURE);

    expect(coverReferences(db, episodeId)).toEqual([PICTURE]);
  });
});

describe("coverPrompt", () => {
  it("says there is no text anywhere, and never leaves it to the picture service to add some", () => {
    const prompt = coverPrompt(db, episodeId);
    expect(prompt).toContain(NO_COVER_TEXT_LINE);
    expect(prompt).toContain(NO_TEXT_LINE);
  });

  it("names the story and asks for a tall poster-like frame", () => {
    expect(coverPrompt(db, episodeId)).toContain('"The Letter"');
    expect(coverPrompt(db, episodeId)).toContain("9:16");
  });

  it("mentions the reference images only once there are some", () => {
    expect(coverPrompt(db, episodeId)).not.toContain("Reference images");

    const mina = insertCharacter(db, { description: "A clerk", name: "Mina" });
    chooseCast(db, episodeId, [mina.id]);
    saveIdentity(db, mina.id, PICTURE);
    approveIdentity(db, mina.id, PICTURE);

    expect(coverPrompt(db, episodeId)).toContain("Reference images: Image 1");
  });
});
