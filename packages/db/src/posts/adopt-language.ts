import { z } from "zod";
import type { Database } from "../database";
import { LANGUAGES, storyLanguage, type Language } from "../episodes/languages";

const languageSchema = z.enum(LANGUAGES);

const pendingTextSchema = z.object({
  caption: z.string(),
  coverMs: z.number(),
  episodeId: z.string(),
  hashtags: z.string(),
  title: z.string(),
});

const pendingPostSchema = z.object({
  channelId: z.string(),
  episodeId: z.string(),
  link: z.string().nullable(),
  name: z.string(),
  platform: z.string(),
  postId: z.string().nullable(),
  problem: z.string().nullable(),
  readAt: z.number().nullable(),
  sentAt: z.number(),
  state: z.string(),
  time: z.number(),
  uploadId: z.string(),
  videoKey: z.string(),
});

const episodeLanguageSchema = z.object({ language: z.string().nullable() });
const scriptTextSchema = z.object({ hook: z.string(), question: z.string() });

const tableExists = (db: Database, name: string): boolean =>
  db.$client.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name) !==
  undefined;

const languageOfEpisode = (db: Database, episodeId: string): Language => {
  const episode = episodeLanguageSchema
    .optional()
    .parse(db.$client.prepare("SELECT language FROM episodes WHERE id = ?").get(episodeId));
  const known = languageSchema.safeParse(episode?.language);
  if (known.success) {
    return known.data;
  }
  const script = scriptTextSchema
    .optional()
    .parse(
      db.$client.prepare("SELECT hook, question FROM scripts WHERE episode_id = ?").get(episodeId),
    );
  const question = script?.question ?? "";
  return storyLanguage(null, question !== "" ? question : (script?.hook ?? ""));
};

const dropIfEmpty = (db: Database, table: string): void => {
  if (!tableExists(db, table)) {
    return;
  }
  const left = db.$client.prepare(`SELECT 1 FROM ${table} LIMIT 1`).get();
  if (!left) {
    db.$client.exec(`DROP TABLE ${table}`);
  }
};

/** Moves texts and posts of episodes that had no language into the real tables. */
export const adoptSourceLanguage = (db: Database): void => {
  if (tableExists(db, "pending_episode_texts")) {
    const rows = pendingTextSchema.array().parse(
      db.$client
        .prepare(
          `SELECT caption, cover_ms AS coverMs, episode_id AS episodeId, hashtags, title
             FROM pending_episode_texts`,
        )
        .all(),
    );
    const insert = db.$client.prepare(
      `INSERT OR IGNORE INTO episode_texts (caption, cover_ms, episode_id, hashtags, language, title)
       VALUES (?, ?, ?, ?, ?, ?)`,
    );
    const remove = db.$client.prepare("DELETE FROM pending_episode_texts WHERE episode_id = ?");
    for (const row of rows) {
      insert.run(
        row.caption,
        row.coverMs,
        row.episodeId,
        row.hashtags,
        languageOfEpisode(db, row.episodeId),
        row.title,
      );
      remove.run(row.episodeId);
    }
    dropIfEmpty(db, "pending_episode_texts");
  }
  if (tableExists(db, "pending_episode_posts")) {
    const rows = pendingPostSchema.array().parse(
      db.$client
        .prepare(
          `SELECT channel_id AS channelId, episode_id AS episodeId, link, name, platform,
                    post_id AS postId, problem, read_at AS readAt, sent_at AS sentAt, state, time,
                    upload_id AS uploadId, video_key AS videoKey
             FROM pending_episode_posts`,
        )
        .all(),
    );
    const insert = db.$client.prepare(
      `INSERT OR IGNORE INTO episode_posts (
         channel_id, episode_id, language, link, name, platform, post_id, problem,
         read_at, sent_at, state, time, upload_id, video_key
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    const remove = db.$client.prepare(
      "DELETE FROM pending_episode_posts WHERE episode_id = ? AND channel_id = ?",
    );
    for (const row of rows) {
      insert.run(
        row.channelId,
        row.episodeId,
        languageOfEpisode(db, row.episodeId),
        row.link,
        row.name,
        row.platform,
        row.postId,
        row.problem,
        row.readAt,
        row.sentAt,
        row.state,
        row.time,
        row.uploadId,
        row.videoKey,
      );
      remove.run(row.episodeId, row.channelId);
    }
    dropIfEmpty(db, "pending_episode_posts");
  }
};
