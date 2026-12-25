import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { brandedText } from "../branded-text";
import { pictureNameSchema } from "../pictures/picture-name";
import { stories, storyId } from "../stories/table";

const pictureName = brandedText(pictureNameSchema);

/**
 * The pictures of places and shots. `key` stands for what a picture was drawn from, not for a part
 * of the script, so a part that a new version did not change keeps its picture.
 */
export const storyPictures = sqliteTable(
  "story_pictures",
  {
    /** Empty until the user approves this picture. */
    approvedAt: integer("approved_at", { mode: "timestamp_ms" }),
    key: text("key").notNull(),
    picture: pictureName("picture").notNull(),
    storyId: storyId("story_id")
      .notNull()
      .references(() => stories.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.storyId, table.key] })],
);

export type StoryPicture = typeof storyPictures.$inferSelect;

/** At most one row. It exists while pictures are drawn, and stays when the drawing paused. */
export const pictureQueue = sqliteTable("picture_queue", {
  id: integer("id").primaryKey(),
  /** Flow itself warned, so nothing starts until the user looked. */
  isWarning: integer("is_warning", { mode: "boolean" }).notNull(),
  /** Why it paused. Empty while a picture is drawn. */
  problem: text("problem"),
  /** Stays empty after the story was deleted, so a warning is not lost with it. */
  storyId: storyId("story_id").references(() => stories.id, { onDelete: "set null" }),
});
