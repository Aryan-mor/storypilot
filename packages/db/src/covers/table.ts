import { primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { LANGUAGES } from "../episodes/languages";
import { episodeId, episodes } from "../episodes/table";

/** What the cover of an episode shows in one language, before any picture of it is drawn. */
export const episodeCovers = sqliteTable(
  "episode_covers",
  {
    /** The small mark with the episode number, such as "Ep 3". */
    badge: text("badge").notNull(),
    episodeId: episodeId("episode_id")
      .notNull()
      .references(() => episodes.id, { onDelete: "cascade" }),
    /** Three to six words, in the language. */
    headline: text("headline").notNull(),
    /** Describes the one face and the place of the cover picture, without text in it. */
    imagePrompt: text("image_prompt").notNull(),
    language: text("language", { enum: LANGUAGES }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.episodeId, table.language] })],
);

export type EpisodeCover = typeof episodeCovers.$inferSelect;
