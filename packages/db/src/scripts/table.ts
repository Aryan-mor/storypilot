import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { brandedText } from "../branded-text";
import { characterId, characters, lookId, looks } from "../characters/table";
import { LANGUAGES } from "../episodes/languages";
import { episodeId, episodes } from "../episodes/table";
import { jsonText } from "../json-text";
import { placeId, places } from "../places/table";
import { EPISODE_ENDINGS } from "./endings";
import { MOTIONS } from "./motions";
import {
  sceneIdSchema,
  scriptIdSchema,
  scriptLookIdSchema,
  scriptPlaceIdSchema,
  shotIdSchema,
} from "./script-id";

const scriptId = brandedText(scriptIdSchema);
const scriptPlaceId = brandedText(scriptPlaceIdSchema);
const scriptLookId = brandedText(scriptLookIdSchema);
const sceneId = brandedText(sceneIdSchema);
const shotId = brandedText(shotIdSchema);
const texts = jsonText(z.array(z.string()));

/** The newest script of an episode. Each new version gets a new id, and nothing of the old one stays. */
export const scripts = sqliteTable("scripts", {
  /** Empty until the user approves this version. */
  approvedAt: integer("approved_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  /** A question, a pause, or the last episode. Older rows are questions. */
  ending: text("ending", { enum: EPISODE_ENDINGS }).notNull().default("question"),
  episodeId: episodeId("episode_id")
    .notNull()
    .unique()
    .references(() => episodes.id, { onDelete: "cascade" }),
  hook: text("hook").notNull(),
  id: scriptId("id").primaryKey(),
  options: texts("options").notNull(),
  question: text("question").notNull(),
  /** Closing teaser of a to-be-continued episode. Empty on older rows and other endings. */
  teaser: text("teaser").notNull().default(""),
});

/**
 * The places of a script. A new one is only a proposal. It enters the library when the user approves
 * the script, and from then on its words are those of the library.
 */
export const scriptPlaces = sqliteTable(
  "script_places",
  {
    /** For a proposal: the name of an earlier place that it shows after something changed there. */
    changedFrom: text("changed_from"),
    description: text("description").notNull(),
    id: scriptPlaceId("id").primaryKey(),
    name: text("name").notNull(),
    /** The place in the library, which cannot be deleted while a script uses it. */
    placeId: placeId("library_place_id").references(() => places.id),
    position: integer("position").notNull(),
    scriptId: scriptId("script_id")
      .notNull()
      .references(() => scripts.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("script_places_script_id_idx").on(table.scriptId),
    index("script_places_library_place_id_idx").on(table.placeId),
  ],
);

/**
 * The looks that a script uses. Like a place, a new one is only
 * a proposal until the user approves the script.
 */
export const scriptLooks = sqliteTable(
  "script_looks",
  {
    characterId: characterId("character_id")
      .notNull()
      .references(() => characters.id),
    id: scriptLookId("id").primaryKey(),
    /** The look in the library, which cannot be deleted while a script uses it. */
    lookId: lookId("library_look_id").references(() => looks.id),
    name: text("name").notNull(),
    outfit: text("outfit").notNull(),
    position: integer("position").notNull(),
    scriptId: scriptId("script_id")
      .notNull()
      .references(() => scripts.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("script_looks_script_id_idx").on(table.scriptId),
    index("script_looks_character_id_idx").on(table.characterId),
    index("script_looks_library_look_id_idx").on(table.lookId),
  ],
);

export const scriptScenes = sqliteTable(
  "script_scenes",
  {
    id: sceneId("id").primaryKey(),
    placeId: scriptPlaceId("place_id")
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
 * The people in the picture of a shot. A character of a script cannot be deleted.
 */
export const shotCharacters = sqliteTable(
  "shot_characters",
  {
    characterId: characterId("character_id")
      .notNull()
      .references(() => characters.id),
    /** Empty for the character in their own clothes. */
    lookId: scriptLookId("script_look_id").references(() => scriptLooks.id, {
      onDelete: "cascade",
    }),
    position: integer("position").notNull(),
    shotId: shotId("shot_id")
      .notNull()
      .references(() => scriptShots.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.shotId, table.characterId] }),
    index("shot_characters_character_id_idx").on(table.characterId),
    index("shot_characters_script_look_id_idx").on(table.lookId),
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

/**
 * Spoken words of an extra language. The source script stays in `scripts` and `shot_lines`.
 * Speakers and pictures stay those of the source.
 */
export const scriptVersions = sqliteTable(
  "script_versions",
  {
    /** Empty until the user approves this language. */
    approvedAt: integer("approved_at", { mode: "timestamp_ms" }),
    episodeId: episodeId("episode_id")
      .notNull()
      .references(() => episodes.id, { onDelete: "cascade" }),
    hook: text("hook").notNull(),
    language: text("language", { enum: LANGUAGES }).notNull(),
    /** True after the source script changed and the owner still has to read these lines. */
    needsReview: integer("needs_review", { mode: "boolean" }).notNull(),
    options: texts("options").notNull(),
    question: text("question").notNull(),
    /** Translated closing teaser. Empty on older rows and other endings. */
    teaser: text("teaser").notNull().default(""),
  },
  (table) => [primaryKey({ columns: [table.episodeId, table.language] })],
);

export const scriptVersionLines = sqliteTable(
  "script_version_lines",
  {
    episodeId: episodeId("episode_id")
      .notNull()
      .references(() => episodes.id, { onDelete: "cascade" }),
    language: text("language", { enum: LANGUAGES }).notNull(),
    position: integer("position").notNull(),
    shotId: shotId("shot_id")
      .notNull()
      .references(() => scriptShots.id, { onDelete: "cascade" }),
    style: text("style").notNull(),
    text: text("text").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.episodeId, table.language, table.shotId, table.position] }),
    index("script_version_lines_shot_id_idx").on(table.shotId),
  ],
);
