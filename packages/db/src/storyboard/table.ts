import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { brandedText } from "../branded-text";
import { episodeId, episodes } from "../episodes/table";
import { pictureNameSchema } from "../pictures/picture-name";

const pictureName = brandedText(pictureNameSchema);

/**
 * The pictures of places and shots. `key` stands for what a picture was drawn from, not for a part
 * of the script, so a part that a new version did not change keeps its picture.
 */
export const episodePictures = sqliteTable(
  "episode_pictures",
  {
    /** Empty until the user approves this picture. */
    approvedAt: integer("approved_at", { mode: "timestamp_ms" }),
    episodeId: episodeId("episode_id")
      .notNull()
      .references(() => episodes.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    picture: pictureName("picture").notNull(),
  },
  (table) => [primaryKey({ columns: [table.episodeId, table.key] })],
);

export type EpisodePicture = typeof episodePictures.$inferSelect;

/**
 * The queue's row exists while pictures are drawn, and stays when the drawing paused. A second row
 * holds a warning of Flow until it is lifted.
 */
export const pictureQueue = sqliteTable("picture_queue", {
  /** Stays empty after the episode was deleted, so a warning is not lost with it. */
  episodeId: episodeId("episode_id").references(() => episodes.id, { onDelete: "set null" }),
  id: integer("id").primaryKey(),
  /** Flow itself warned, so nothing starts until the user looked. */
  isWarning: integer("is_warning", { mode: "boolean" }).notNull(),
  /** Why it paused. Empty while a picture is drawn. */
  problem: text("problem"),
});
