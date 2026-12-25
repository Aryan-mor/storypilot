import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { brandedText } from "../branded-text";
import { characterId, characters } from "../characters/table";
import { placeId, places } from "../places/table";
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

/** The places that the episodes of a project can use. */
export const projectPlaces = sqliteTable(
  "project_places",
  {
    placeId: placeId("place_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    projectId: projectId("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.projectId, table.placeId] }),
    index("project_places_place_id_idx").on(table.placeId),
  ],
);
