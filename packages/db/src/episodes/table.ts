import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { brandedText } from "../branded-text";
import { characterId, characters, lookId, looks } from "../characters/table";
import { pictureNameSchema } from "../pictures/picture-name";
import { placeId, places } from "../places/table";
import { stories, storyId } from "../stories/table";
import { episodeIdSchema } from "./episode-id";
import { LANGUAGES } from "./languages";
import { DEFAULT_VISUALS, VISUALS } from "./visuals";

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
    /** Starts as that of the episode before. */
    visuals: text("visuals", { enum: VISUALS }).notNull().default(DEFAULT_VISUALS),
  },
  (table) => [uniqueIndex("episodes_story_id_number_idx").on(table.storyId, table.number)],
);

export type Episode = typeof episodes.$inferSelect;

/** The characters that the script of an episode can use. */
export const episodeCharacters = sqliteTable(
  "episode_characters",
  {
    characterId: characterId("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    episodeId: episodeId("episode_id")
      .notNull()
      .references(() => episodes.id, { onDelete: "cascade" }),
    /** The sheet of the character that the shots are drawn from. Empty before the first such shot. */
    picture: brandedText(pictureNameSchema)("picture"),
  },
  (table) => [
    primaryKey({ columns: [table.episodeId, table.characterId] }),
    index("episode_characters_character_id_idx").on(table.characterId),
  ],
);

/**
 * The sheet of a look that the shots of an episode are drawn from. It is saved with the first shot, so
 * a newer sheet in the library does not change the episode by itself.
 */
export const episodeLooks = sqliteTable(
  "episode_looks",
  {
    episodeId: episodeId("episode_id")
      .notNull()
      .references(() => episodes.id, { onDelete: "cascade" }),
    lookId: lookId("look_id")
      .notNull()
      .references(() => looks.id, { onDelete: "cascade" }),
    picture: brandedText(pictureNameSchema)("picture").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.episodeId, table.lookId] }),
    index("episode_looks_look_id_idx").on(table.lookId),
  ],
);

/** The places that the script of an episode can use. */
export const episodePlaces = sqliteTable(
  "episode_places",
  {
    episodeId: episodeId("episode_id")
      .notNull()
      .references(() => episodes.id, { onDelete: "cascade" }),
    /**
     * What the shots there are drawn from. It is saved with the first one, so a newer picture in the
     * library does not change the episode by itself.
     */
    picture: brandedText(pictureNameSchema)("picture"),
    placeId: placeId("place_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.episodeId, table.placeId] }),
    index("episode_places_place_id_idx").on(table.placeId),
  ],
);
