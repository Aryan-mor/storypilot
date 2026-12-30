import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { geminiChatPathSchema } from "@packages/protocol/chat";
import { flowProjectPathSchema } from "@packages/protocol/flow-project";
import { brandedText } from "../branded-text";
import { lookId, looks } from "../characters/table";
import { LANGUAGES, languageSchema, type Language } from "../episodes/languages";
import { jsonText } from "../json-text";
import { projectId, projects } from "../projects/table";
import { worldColumn } from "../worlds/world-column";
import { storyIdSchema } from "./story-id";

export const storyId = brandedText(storyIdSchema);
const flowProjectPath = brandedText(flowProjectPathSchema);
const geminiChatPath = brandedText(geminiChatPathSchema);

/** A series. Its chat and Flow project are shared by all of its episodes. */
export const stories = sqliteTable(
  "stories",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    /** Empty until the first picture of the story opens a project in Flow. */
    flowProjectPath: flowProjectPath("flow_project_path"),
    /** Empty until the first message of the story opens a chat in Gemini. */
    geminiChatPath: geminiChatPath("gemini_chat_path"),
    id: storyId("id").primaryKey(),
    /** Ordered languages of the story. Always includes the original. */
    languages: jsonText(z.array(languageSchema).min(1))("languages").notNull(),
    /** The language the scripts are written in. */
    /** Empty only for an old story whose episodes disagree on it, until the user chooses it. */
    originalLanguage: text("original_language", { enum: LANGUAGES }),
    projectId: projectId("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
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
