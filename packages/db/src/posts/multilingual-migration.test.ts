import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, expect, it } from "vitest";
import { z } from "zod";
import { closeDatabase, openDatabase, type Database } from "../database";
import { episodeIdSchema } from "../episodes/episode-id";
import { copyMigrationsBefore } from "../old-migrations";
import { pictureNameSchema } from "../pictures/picture-name";
import { findEpisodeText, listPosts } from "./query";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../migrations");
const WITH_LANGUAGE = episodeIdSchema.parse("3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41");
const WITHOUT_LANGUAGE = episodeIdSchema.parse("4a1d5c2f-9e4b-4d68-8a1f-3e8c9b7d6f52");
const PICTURE = pictureNameSchema.parse("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png");

const OLD_ROWS = `
INSERT INTO projects (id, name, created_at) VALUES ('p', 'Shop', 1);
INSERT INTO stories (id, project_id, title, created_at) VALUES ('s', 'p', 'Letter', 1);
INSERT INTO episodes (id, story_id, number, created_at, language)
  VALUES ('${WITH_LANGUAGE}', 's', 1, 1, 'en'), ('${WITHOUT_LANGUAGE}', 's', 2, 1, NULL);
INSERT INTO scripts (id, episode_id, hook, options, question, created_at)
  VALUES ('0b9f4d5e-3c1a-4c57-9f0e-2d7b8a6c5e41', '${WITHOUT_LANGUAGE}', 'Hook', '["A","B"]', 'مینا چی کار کنه؟', 1);
INSERT INTO episode_texts (episode_id, caption, cover_ms, hashtags, title)
  VALUES
    ('${WITH_LANGUAGE}', 'English caption', 1200, '["#a"]', 'English title'),
    ('${WITHOUT_LANGUAGE}', 'Persian caption', 800, '["#b"]', 'Persian title');
INSERT INTO episode_posts (
  channel_id, episode_id, link, name, platform, post_id, problem, read_at, sent_at, state, time, upload_id, video_key
) VALUES
  ('ig', '${WITH_LANGUAGE}', 'https://example.com/p', 'Gram', 'instagram', 'post-1', NULL, 9, 8, 'posted', 7, 'up-1', 'video-en'),
  ('yt', '${WITHOUT_LANGUAGE}', NULL, 'Tube', 'youtube', 'post-2', 'wait', 6, 5, 'waiting', 4, 'up-2', 'video-fa');
INSERT INTO episode_pictures (episode_id, key, picture, approved_at)
  VALUES ('${WITH_LANGUAGE}', 'shot-key', '${PICTURE}', 3);
INSERT INTO episode_recordings (episode_id, key, id, files, approved_at)
  VALUES ('${WITH_LANGUAGE}', 'voice-key', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '[{"lineCount":1,"mediaType":"audio/wav","name":"a.wav"}]', 2);
`;

let db: Database;
let folder: string;
let file: string;

beforeEach(() => {
  folder = mkdtempSync(path.join(tmpdir(), "storypilot-multilingual-"));
  file = path.join(folder, "old.db");
  const old = openDatabase(file, copyMigrationsBefore(folder, "_multilingual"));
  old.$client.exec(OLD_ROWS);
  closeDatabase(old);
  db = openDatabase(file, MIGRATIONS);
});

afterEach(() => {
  closeDatabase(db);
  rmSync(folder, { force: true, recursive: true });
});

it("keeps texts and posts, resolves a missing language, and leaves pictures and recordings", () => {
  expect(findEpisodeText(db, WITH_LANGUAGE, "en")).toMatchObject({
    caption: "English caption",
    coverMs: 1200,
    title: "English title",
  });
  expect(findEpisodeText(db, WITHOUT_LANGUAGE, "fa")).toMatchObject({
    caption: "Persian caption",
    coverMs: 800,
    title: "Persian title",
  });
  expect(listPosts(db, WITH_LANGUAGE, "en")).toMatchObject([
    {
      channelId: "ig",
      language: "en",
      link: "https://example.com/p",
      postId: "post-1",
      state: "posted",
      uploadId: "up-1",
      videoKey: "video-en",
    },
  ]);
  expect(listPosts(db, WITHOUT_LANGUAGE, "fa")).toMatchObject([
    {
      channelId: "yt",
      language: "fa",
      postId: "post-2",
      problem: "wait",
      state: "waiting",
      uploadId: "up-2",
      videoKey: "video-fa",
    },
  ]);
  expect(
    db.$client
      .prepare("SELECT key, picture FROM episode_pictures WHERE episode_id = ?")
      .get(WITH_LANGUAGE),
  ).toEqual({ key: "shot-key", picture: PICTURE });
  expect(
    db.$client
      .prepare("SELECT key FROM episode_recordings WHERE episode_id = ?")
      .get(WITH_LANGUAGE),
  ).toEqual({ key: "voice-key" });
  expect(
    db.$client.prepare("SELECT 1 FROM sqlite_master WHERE name = 'pending_episode_texts'").get(),
  ).toBeUndefined();
});

it("opens the backup as the old schema", () => {
  closeDatabase(db);
  const backup = new DatabaseSync(`${file}.before-multilingual`);
  const columns = z
    .object({ name: z.string() })
    .array()
    .parse(backup.prepare("PRAGMA table_info(episode_texts)").all())
    .map(({ name }) => name);
  expect(columns).toEqual(["caption", "cover_ms", "episode_id", "hashtags", "title"]);
  backup.close();
  db = openDatabase(file, MIGRATIONS);
});
