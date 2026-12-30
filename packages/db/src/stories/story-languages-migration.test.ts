import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "../database";
import { episodeIdSchema } from "../episodes/episode-id";
import { copyMigrationsBefore } from "../old-migrations";
import { findScript } from "../scripts/query";
import { findScriptVersion } from "../scripts/version-query";
import { storiesWithDisagreeingLanguages } from "./adopt-languages";
import { findStory, listStories } from "./query";
import { storyIdSchema } from "./story-id";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../migrations");
const ENGLISH = storyIdSchema.parse("3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41");
const MIXED = storyIdSchema.parse("4a1d5c2f-9e4b-4d68-8a1f-3e8c9b7d6f52");
const EMPTY = storyIdSchema.parse("5b2e6d30-0f5c-4e79-9b20-4f9d0c8e7a63");
const ENGLISH_EPISODE = episodeIdSchema.parse("6c3f7e41-1a6d-4f80-8c31-5a0e1d9f8b74");
const MIXED_EN = episodeIdSchema.parse("7d408f52-2b7e-4091-9d42-6b1f2e0a9c85");
const MIXED_FA = episodeIdSchema.parse("8e519063-3c8f-41a2-8e53-7c203f1b0d96");
const EMPTY_EPISODE = episodeIdSchema.parse("9f620174-4d90-42b3-9f64-8d31402c1e07");

const OLD_ROWS = `
INSERT INTO projects (id, name, created_at) VALUES ('p', 'Shop', 1);
INSERT INTO stories (id, project_id, title, created_at) VALUES
  ('${ENGLISH}', 'p', 'East Lynne', 1),
  ('${MIXED}', 'p', 'Mixed', 2),
  ('${EMPTY}', 'p', 'Carwash', 3);
INSERT INTO episodes (id, story_id, number, created_at, language) VALUES
  ('${ENGLISH_EPISODE}', '${ENGLISH}', 1, 1, 'en'),
  ('${MIXED_EN}', '${MIXED}', 1, 1, 'en'),
  ('${MIXED_FA}', '${MIXED}', 2, 1, 'fa'),
  ('${EMPTY_EPISODE}', '${EMPTY}', 1, 1, NULL);
INSERT INTO scripts (id, episode_id, hook, options, question, created_at, approved_at)
  VALUES
    ('0b9f4d5e-3c1a-4c57-9f0e-2d7b8a6c5e41', '${ENGLISH_EPISODE}', 'A letter', '["Open","Burn"]', 'What now?', 1, 2),
    ('1c0a5e6f-4d2b-4d68-8a1f-3e8c9b7d6f52', '${MIXED_EN}', 'Hook', '["A","B"]', 'What now?', 1, NULL),
    ('2d1b6f70-5e3c-4e79-9b20-4f9d0c8e7a63', '${MIXED_FA}', 'قلاب', '["الف","ب"]', 'حالا چه؟', 1, NULL);
INSERT INTO script_versions (episode_id, language, hook, options, question, approved_at, needs_review)
  VALUES ('${ENGLISH_EPISODE}', 'fa', 'یک نامه', '["باز کن","بسوزان"]', 'حالا چه؟', 3, 0);
INSERT INTO episode_texts (episode_id, language, caption, cover_ms, hashtags, title)
  VALUES ('${ENGLISH_EPISODE}', 'en', 'English caption', 1200, '["#a"]', 'English title');
INSERT INTO episode_posts (
  channel_id, episode_id, language, link, name, platform, post_id, problem, read_at, sent_at, state, time, upload_id, video_key
) VALUES
  ('ig', '${ENGLISH_EPISODE}', 'en', 'https://example.com/p', 'Gram', 'instagram', 'post-1', NULL, 9, 8, 'posted', 7, 'up-1', 'video-en');
INSERT INTO episode_recordings (episode_id, key, id, files, approved_at)
  VALUES ('${ENGLISH_EPISODE}', 'voice-key', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '[{"lineCount":1,"mediaType":"audio/wav","name":"a.wav"}]', 2);
`;

let db: Database;
let folder: string;
let file: string;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "storypilot-story-languages-"));
  file = path.join(folder, "old.db");
  const old = openDatabase(file, copyMigrationsBefore(folder, "_story_languages"));
  old.$client.exec(OLD_ROWS);
  closeDatabase(old);
  db = openDatabase(file, MIGRATIONS);
});

afterEach(() => {
  closeDatabase(db);
  rmSync(folder, { force: true, recursive: true });
});

it("gives existing stories English and Persian, keeps their work, and lists disagreements", () => {
  expect(findStory(db, ENGLISH)).toMatchObject({
    languages: ["en", "fa"],
    originalLanguage: "en",
    title: "East Lynne",
  });
  expect(findStory(db, EMPTY)).toMatchObject({
    languages: ["en", "fa"],
    originalLanguage: "en",
    title: "Carwash",
  });
  expect(storiesWithDisagreeingLanguages(db)).toEqual([
    { id: MIXED, languages: ["en", "fa"], title: "Mixed" },
  ]);
  expect(findScript(db, ENGLISH_EPISODE)).toMatchObject({
    approvedAt: new Date(2),
    hook: "A letter",
    question: "What now?",
  });
  expect(findScriptVersion(db, ENGLISH_EPISODE, "fa")).toMatchObject({
    approvedAt: new Date(3),
    hook: "یک نامه",
  });
  expect(
    db.$client
      .prepare("SELECT caption, title FROM episode_texts WHERE episode_id = ? AND language = ?")
      .get(ENGLISH_EPISODE, "en"),
  ).toEqual({ caption: "English caption", title: "English title" });
  expect(
    db.$client
      .prepare(
        "SELECT post_id AS postId, video_key AS videoKey FROM episode_posts WHERE episode_id = ?",
      )
      .get(ENGLISH_EPISODE),
  ).toEqual({ postId: "post-1", videoKey: "video-en" });
  expect(
    db.$client
      .prepare("SELECT key FROM episode_recordings WHERE episode_id = ?")
      .get(ENGLISH_EPISODE),
  ).toEqual({ key: "voice-key" });
});

it("lists and opens a story whose episodes disagree, with no original until one is chosen", () => {
  expect(listStories(db).map(({ title }) => title)).toEqual(["Carwash", "Mixed", "East Lynne"]);
  expect(findStory(db, MIXED)).toMatchObject({
    languages: ["en", "fa"],
    originalLanguage: null,
    title: "Mixed",
  });
});
