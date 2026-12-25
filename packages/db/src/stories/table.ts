import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { geminiChatPathSchema } from "@packages/protocol/chat";
import { flowProjectPathSchema } from "@packages/protocol/flow-project";
import { brandedText } from "../branded-text";
import { projectId, projects } from "../projects/table";
import { storyIdSchema } from "./story-id";

export const storyId = brandedText(storyIdSchema);
const flowProjectPath = brandedText(flowProjectPathSchema);
const geminiChatPath = brandedText(geminiChatPathSchema);

/** A series. Its characters, chat and Flow project are shared by all of its episodes. */
export const stories = sqliteTable(
  "stories",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    /** Empty until the first picture of the story opens a project in Flow. */
    flowProjectPath: flowProjectPath("flow_project_path"),
    /** Empty until the first message of the story opens a chat in Gemini. */
    geminiChatPath: geminiChatPath("gemini_chat_path"),
    id: storyId("id").primaryKey(),
    projectId: projectId("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
  },
  (table) => [index("stories_project_id_idx").on(table.projectId)],
);

export type Story = typeof stories.$inferSelect;
