import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { brandedText } from "../branded-text";
import { characterId, characters } from "../characters/table";
import { episodeId, episodes } from "../episodes/table";
import { jsonText } from "../json-text";
import { MOTIONS } from "./motions";
import { placeIdSchema, sceneIdSchema, scriptIdSchema, shotIdSchema } from "./script-id";

const scriptId = brandedText(scriptIdSchema);
const placeId = brandedText(placeIdSchema);
const sceneId = brandedText(sceneIdSchema);
const shotId = brandedText(shotIdSchema);
const texts = jsonText(z.array(z.string()));

/** The newest script of an episode. Each new version gets a new id, and nothing of the old one stays. */
export const scripts = sqliteTable("scripts", {
  /** Empty until the user approves this version. */
  approvedAt: integer("approved_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  episodeId: episodeId("episode_id")
    .notNull()
    .unique()
    .references(() => episodes.id, { onDelete: "cascade" }),
  hook: text("hook").notNull(),
  id: scriptId("id").primaryKey(),
  options: texts("options").notNull(),
  question: text("question").notNull(),
});

export const scriptPlaces = sqliteTable(
  "script_places",
  {
    /** The name of an earlier place that this one shows after something changed there. */
    changedFrom: text("changed_from"),
    description: text("description").notNull(),
    id: placeId("id").primaryKey(),
    name: text("name").notNull(),
    position: integer("position").notNull(),
    scriptId: scriptId("script_id")
      .notNull()
      .references(() => scripts.id, { onDelete: "cascade" }),
  },
  (table) => [index("script_places_script_id_idx").on(table.scriptId)],
);

export const scriptScenes = sqliteTable(
  "script_scenes",
  {
    id: sceneId("id").primaryKey(),
    placeId: placeId("place_id")
      .notNull()
      .references(() => scriptPlaces.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    scriptId: scriptId("script_id")
      .notNull()
      .references(() => scripts.id, { onDelete: "cascade" }),
    /** The time of day, the light and the weather. */
    time: text("time").notNull(),
  },
  (table) => [
    index("script_scenes_script_id_idx").on(table.scriptId),
    index("script_scenes_place_id_idx").on(table.placeId),
  ],
);

export const scriptShots = sqliteTable(
  "script_shots",
  {
    id: shotId("id").primaryKey(),
    motion: text("motion", { enum: MOTIONS }).notNull(),
    /** What the camera sees, in English. */
    picture: text("picture").notNull(),
    position: integer("position").notNull(),
    sceneId: sceneId("scene_id")
      .notNull()
      .references(() => scriptScenes.id, { onDelete: "cascade" }),
  },
  (table) => [index("script_shots_scene_id_idx").on(table.sceneId)],
);

/**
 * The people in the picture of a shot. A character of a script cannot be deleted on its own, but
 * the check runs last, so a story can be deleted with both.
 */
export const shotCharacters = sqliteTable(
  "shot_characters",
  {
    characterId: characterId("character_id")
      .notNull()
      .references(() => characters.id),
    position: integer("position").notNull(),
    shotId: shotId("shot_id")
      .notNull()
      .references(() => scriptShots.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.shotId, table.characterId] }),
    index("shot_characters_character_id_idx").on(table.characterId),
  ],
);

export const shotLines = sqliteTable(
  "shot_lines",
  {
    position: integer("position").notNull(),
    shotId: shotId("shot_id")
      .notNull()
      .references(() => scriptShots.id, { onDelete: "cascade" }),
    /** Empty for the narrator. */
    speakerId: characterId("speaker_id").references(() => characters.id),
    /** How to say it, such as "calm and a little worried". */
    style: text("style").notNull(),
    text: text("text").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.shotId, table.position] }),
    index("shot_lines_speaker_id_idx").on(table.speakerId),
  ],
);
