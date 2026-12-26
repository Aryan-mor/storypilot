import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { brandedText } from "../branded-text";
import { episodeId, episodes } from "../episodes/table";
import { jsonText } from "../json-text";
import { recordingFileSchema, recordingIdSchema } from "./recording-file";

/**
 * The spoken parts of an episode. `key` stands for what is said and in which voices, not for a part
 * of the script, so a part that a new version did not change keeps its recording.
 */
export const episodeRecordings = sqliteTable(
  "episode_recordings",
  {
    /** Empty until the user approves this recording. */
    approvedAt: integer("approved_at", { mode: "timestamp_ms" }),
    episodeId: episodeId("episode_id")
      .notNull()
      .references(() => episodes.id, { onDelete: "cascade" }),
    /** In the order to play them. */
    files: jsonText(z.array(recordingFileSchema).min(1))("files").notNull(),
    /** A new one each time the part is recorded. */
    id: brandedText(recordingIdSchema)("id").notNull(),
    key: text("key").notNull(),
  },
  (table) => [primaryKey({ columns: [table.episodeId, table.key] })],
);

export type EpisodeRecording = typeof episodeRecordings.$inferSelect;
