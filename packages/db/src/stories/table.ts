import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { brandedText } from "../branded-text";
import { lookId, looks } from "../characters/table";
import { LANGUAGES, languageSchema, type Language } from "../episodes/languages";
import { jsonText } from "../json-text";
import { projectId, projects } from "../projects/table";
import { MUSIC_TRACKS, STORY_PACES, SUBTITLE_STYLES } from "../scripts/style-enums";
import { worldColumn } from "../worlds/world-column";
import {
  DEFAULT_LINE_GAP_MS,
  DEFAULT_MAX_SECONDS,
  DEFAULT_MIN_SECONDS,
  DEFAULT_MUSIC_TRACK,
  DEFAULT_PACE,
  DEFAULT_SUBTITLE_STYLE,
} from "./defaults";
import { flowProjectPathSchema, geminiChatPathSchema } from "./google-paths";
import { SPEECH_MODES } from "./speech-modes";
import { storyIdSchema } from "./story-id";

export {
  DEFAULT_LINE_GAP_MS,
  DEFAULT_MAX_SECONDS,
  DEFAULT_MIN_SECONDS,
  DEFAULT_MUSIC_TRACK,
  DEFAULT_PACE,
  DEFAULT_SUBTITLE_STYLE,
} from "./defaults";

export const storyId = brandedText(storyIdSchema);
const flowProjectPath = brandedText(flowProjectPathSchema);
const geminiChatPath = brandedText(geminiChatPathSchema);

export const stories = sqliteTable(
  "stories",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    /** The camera of a video flies to whoever is speaking. */
    followSpeaker: integer("follow_speaker", { mode: "boolean" }).notNull().default(false),
    /** Where Flow keeps the pictures of this story. Set the first time a picture is drawn. */
    flowProjectPath: flowProjectPath("flow_project_path"),
    /** Where Gemini keeps the conversation of this story. Set the first time it writes a script. */
    geminiChatPath: geminiChatPath("gemini_chat_path"),
    id: storyId("id").primaryKey(),
    /** Ordered languages of the story. Always includes the original. */
    languages: jsonText(z.array(languageSchema).min(1))("languages").notNull(),
    /** The language the scripts are written in. */
    /** Empty only for an old story whose episodes disagree on it, until the user chooses it. */
    originalLanguage: text("original_language", { enum: LANGUAGES }),
    /** Pause between spoken lines of a shot, in milliseconds. */
    lineGapMs: integer("line_gap_ms").notNull().default(DEFAULT_LINE_GAP_MS),
    /** Longest finished video of an episode, including the end card. */
    maxSeconds: integer("max_seconds").notNull().default(DEFAULT_MAX_SECONDS),
    /** Shortest spoken length of an episode. */
    minSeconds: integer("min_seconds").notNull().default(DEFAULT_MIN_SECONDS),
    /** Built-in background music bed under episodes of this story. */
    musicTrack: text("music_track", { enum: MUSIC_TRACKS }).notNull().default(DEFAULT_MUSIC_TRACK),
    /** Editing and camera pace of episodes in this story. */
    pace: text("pace", { enum: STORY_PACES }).notNull().default(DEFAULT_PACE),
    projectId: projectId("project_id")
      .notNull()
      .references(() => projects.id),
    /** Burned-in subtitle treatment for episodes in this story. */
    subtitleStyle: text("subtitle_style", { enum: SUBTITLE_STYLES })
      .notNull()
      .default(DEFAULT_SUBTITLE_STYLE),
    title: text("title").notNull(),
    /** The visual style of this story's pictures. Locked once a story is created. */
    world: worldColumn(),
  },
  (table) => [index("stories_project_id_idx").on(table.projectId)],
);

export type Story = typeof stories.$inferSelect;

export interface StoryLanguages {
  languages: readonly Language[];
  originalLanguage: Language;
}

/** The looks that belong to one story, because its script added them. All others are for every story. */
/**
 * Looks that belong only to this story, and not to the project. Deleting the story deletes
 * them too.
 */
export const storyLooks = sqliteTable(
  "story_looks",
  {
    lookId: lookId("look_id")
      .primaryKey()
      .references(() => looks.id, { onDelete: "cascade" }),
    storyId: storyId("story_id")
      .notNull()
      .references(() => stories.id, { onDelete: "cascade" }),
  },
  (table) => [index("story_looks_story_id_idx").on(table.storyId)],
);

/** How characters speak in the videos of a story. A missing row means the default of the language. */
export const storySpeech = sqliteTable(
  "story_speech",
  {
    language: text("language", { enum: LANGUAGES }).notNull(),
    mode: text("mode", { enum: SPEECH_MODES }).notNull(),
    /** The language that is heard in the videos of `language`. */
    spokenIn: text("spoken_in", { enum: LANGUAGES }).notNull(),
    storyId: storyId("story_id")
      .notNull()
      .references(() => stories.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.storyId, table.language] })],
);

/**
 * Fixed follow invite of a story, spoken and shown after the closing teaser of a to-be-continued
 * episode. Missing rows fall back to the default of that language.
 */
export const storyFollowTexts = sqliteTable(
  "story_follow_texts",
  {
    language: text("language", { enum: LANGUAGES }).notNull(),
    storyId: storyId("story_id")
      .notNull()
      .references(() => stories.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.storyId, table.language] }),
    index("story_follow_texts_story_id_idx").on(table.storyId),
  ],
);
