import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { brandedText } from "../branded-text";
import { characterId, characters } from "../characters/table";
import { projectIdSchema } from "./project-id";

export const projectId = brandedText(projectIdSchema);

export const projects = sqliteTable("projects", {
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  id: projectId("id").primaryKey(),
  name: text("name").notNull(),
});

export type Project = typeof projects.$inferSelect;

/** The characters that the episodes of a project can use. */
export const projectCharacters = sqliteTable(
  "project_characters",
  {
    characterId: characterId("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    projectId: projectId("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.characterId] }),
    index("project_characters_character_id_idx").on(table.characterId),
  ],
);
