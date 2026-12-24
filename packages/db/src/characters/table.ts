import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { brandedText } from "../branded-text";
import { pictureNameSchema } from "../pictures/picture-name";
import { stories, storyId } from "../stories/table";
import { characterIdSchema } from "./character-id";
import { SHEET_KINDS } from "./sheet-kinds";

export const characterId = brandedText(characterIdSchema);
const pictureName = brandedText(pictureNameSchema);

export const characters = sqliteTable(
  "characters",
  {
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    description: text("description").notNull(),
    id: characterId("id").primaryKey(),
    name: text("name").notNull(),
    outfit: text("outfit").notNull(),
    storyId: storyId("story_id")
      .notNull()
      .references(() => stories.id, { onDelete: "cascade" }),
  },
  (table) => [index("characters_story_id_idx").on(table.storyId)],
);

export type Character = typeof characters.$inferSelect;

/** The newest picture of each kind. An older one stays only as a file. */
export const characterSheets = sqliteTable(
  "character_sheets",
  {
    /** Empty until the user approves this picture. */
    approvedAt: integer("approved_at", { mode: "timestamp_ms" }),
    characterId: characterId("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: SHEET_KINDS }).notNull(),
    picture: pictureName("picture").notNull(),
  },
  (table) => [primaryKey({ columns: [table.characterId, table.kind] })],
);

export type CharacterSheet = typeof characterSheets.$inferSelect;
