import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { brandedText } from "../branded-text";
import { episodeId, episodes } from "../episodes/table";
import { takeIdSchema } from "./take-id";

/**
 * The videos of shots. Several takes can have the same `key`, which stands for what a take was made
 * from, not for a part of the script. The file of a take is named after its id.
 */
export const episodeTakes = sqliteTable(
  "episode_takes",
  {
    /** Empty until the user approves this take. At most one take of a key has it. */
    approvedAt: integer("approved_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    episodeId: episodeId("episode_id")
      .notNull()
      .references(() => episodes.id, { onDelete: "cascade" }),
    frames: integer("frames").notNull(),
    id: brandedText(takeIdSchema)("id").primaryKey(),
    key: text("key").notNull(),
    prompt: text("prompt").notNull(),
    seed: integer("seed").notNull(),
  },
  (table) => [index("episode_takes_episode_id_key_idx").on(table.episodeId, table.key)],
);

export type EpisodeTake = typeof episodeTakes.$inferSelect;
