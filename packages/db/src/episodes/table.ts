import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { brandedText } from "../branded-text";
import { stories, storyId } from "../stories/table";
import { episodeIdSchema } from "./episode-id";
import { LANGUAGES } from "./languages";

export const episodeId = brandedText(episodeIdSchema);

export const episodes = sqliteTable(
  "episodes",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    id: episodeId("id").primaryKey(),
    /** What happens in the episode, in the words of the user. Empty until a script was asked for. */
    idea: text("idea"),
    /** Starts as the language of the episode before. Empty until a script was asked for. */
    language: text("language", { enum: LANGUAGES }),
    /** Counts from 1 in each story. It stays the same when an earlier episode is deleted. */
    number: integer("number").notNull(),
    storyId: storyId("story_id")
      .notNull()
      .references(() => stories.id, { onDelete: "cascade" }),
  },
  (table) => [uniqueIndex("episodes_story_id_number_idx").on(table.storyId, table.number)],
);

export type Episode = typeof episodes.$inferSelect;
