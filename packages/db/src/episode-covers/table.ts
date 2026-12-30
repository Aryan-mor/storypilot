import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { brandedText } from "../branded-text";
import { LANGUAGES } from "../episodes/languages";
import { episodeId, episodes } from "../episodes/table";
import { pictureNameSchema } from "../pictures/picture-name";
import { BACKGROUND_SOURCES, COVER_STATES } from "./cover-states";

const pictureName = brandedText(pictureNameSchema);

/** The cover picture of one episode, in one language. A missing row means no cover was started. */
export const episodeCovers = sqliteTable(
  "episode_covers",
  {
    approvedAt: integer("approved_at", { mode: "timestamp_ms" }),
    /** The picture without any text, that the finished cover is drawn on top of. */
    backgroundPicture: pictureName("background_picture"),
    /** Empty until a background exists. */
    backgroundSource: text("background_source", { enum: BACKGROUND_SOURCES }),
    /** The finished 1080x1920 picture with its text burned in. Empty until it is rendered. */
    cover: pictureName("cover"),
    episodeId: episodeId("episode_id")
      .notNull()
      .references(() => episodes.id, { onDelete: "cascade" }),
    /** Suggested from the script's hook when empty. */
    hook: text("hook"),
    language: text("language", { enum: LANGUAGES }).notNull(),
    /** Defaults to "Episode 1" or its translation when empty. */
    episodeLabel: text("episode_label"),
    /** The last problem of a generation or a render. Empty while nothing failed. */
    problem: text("problem"),
    /** What was last sent to the picture service to draw the background. */
    prompt: text("prompt"),
    status: text("status", { enum: COVER_STATES }).notNull().default("idle"),
    /** Defaults to the title of the story when empty. */
    title: text("title"),
  },
  (table) => [primaryKey({ columns: [table.episodeId, table.language] })],
);

export type EpisodeCoverRow = typeof episodeCovers.$inferSelect;
