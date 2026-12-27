import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { PLATFORMS } from "@packages/social/channel";
import { episodeId, episodes } from "../episodes/table";
import { jsonText } from "../json-text";
import { projectId, projects } from "../projects/table";
import { POST_STATES } from "./post-states";

/** The channels of Postiz that the stories of a project go to. */
export const projectChannels = sqliteTable(
  "project_channels",
  {
    channelId: text("channel_id").notNull(),
    name: text("name").notNull(),
    platform: text("platform", { enum: PLATFORMS }).notNull(),
    projectId: projectId("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.projectId, table.channelId] })],
);

export type ProjectChannel = typeof projectChannels.$inferSelect;

/** What is written under the video of an episode. */
export const episodeTexts = sqliteTable("episode_texts", {
  caption: text("caption").notNull(),
  /** Where the frame for the Instagram cover is in the video. */
  coverMs: integer("cover_ms").notNull(),
  episodeId: episodeId("episode_id")
    .primaryKey()
    .references(() => episodes.id, { onDelete: "cascade" }),
  hashtags: jsonText(z.array(z.string().min(1)))("hashtags").notNull(),
  title: text("title").notNull(),
});

/** One for each episode and channel: what StoryPilot last knew about its post. */
export const episodePosts = sqliteTable(
  "episode_posts",
  {
    channelId: text("channel_id").notNull(),
    episodeId: episodeId("episode_id")
      .notNull()
      .references(() => episodes.id, { onDelete: "cascade" }),
    link: text("link"),
    name: text("name").notNull(),
    platform: text("platform", { enum: PLATFORMS }).notNull(),
    /** Empty until Postiz said which post it made. */
    postId: text("post_id"),
    problem: text("problem"),
    /** When Postiz was last asked about it. */
    readAt: integer("read_at", { mode: "timestamp_ms" }),
    /** When the request that created it was sent, or ended without an answer. */
    sentAt: integer("sent_at", { mode: "timestamp_ms" }).notNull(),
    state: text("state", { enum: POST_STATES }).notNull(),
    time: integer("time", { mode: "timestamp_ms" }).notNull(),
    /** Each upload has its own, and the post carries it. */
    uploadId: text("upload_id").notNull(),
    /** Which video of the episode was sent. */
    videoKey: text("video_key").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.episodeId, table.channelId] }),
    index("episode_posts_state_idx").on(table.state),
  ],
);

export type EpisodePost = typeof episodePosts.$inferSelect;
