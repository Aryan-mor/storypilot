import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { brandedText } from "../branded-text";
import { LANGUAGES } from "../episodes/languages";
import { pictureNameSchema } from "../pictures/picture-name";
import { kindColumn, worldColumn } from "../worlds/world-column";
import { characterIdSchema, lookIdSchema } from "./character-id";

export const characterId = brandedText(characterIdSchema);
export const lookId = brandedText(lookIdSchema);
const pictureName = brandedText(pictureNameSchema);

/** The people of the whole app. A project and an episode choose from them. */
export const characters = sqliteTable("characters", {
  /** Empty until the user approves the identity sheet. */
  approvedAt: integer("approved_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  description: text("description").notNull(),
  /** A photo of the user's own that the identity sheet takes the face from. */
  facePhoto: pictureName("face_photo"),
  id: characterId("id").primaryKey(),
  /** Empty for a character from before the app asked for it. */
  kind: kindColumn("kind"),
  name: text("name").notNull(),
  /** The newest identity sheet. An older one stays only as a file. */
  picture: pictureName("picture"),
  /** The name of a voice of the service that speaks. Empty until one is chosen. */
  voice: text("voice"),
  world: worldColumn(),
});

export type Character = typeof characters.$inferSelect;

/** Another outfit or condition of a character than the one on their own sheet. */
export const looks = sqliteTable(
  "looks",
  {
    /** Empty until the user approves the outfit sheet. */
    approvedAt: integer("approved_at", { mode: "timestamp_ms" }),
    characterId: characterId("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    /** The identity sheet that the outfit sheet was drawn from. */
    drawnFrom: pictureName("drawn_from"),
    id: lookId("id").primaryKey(),
    name: text("name").notNull(),
    outfit: text("outfit").notNull(),
    /** The newest outfit sheet. An older one stays only as a file. */
    picture: pictureName("picture"),
    /** A picture of the user's own that the outfit sheet is drawn after. */
    referencePicture: pictureName("reference_picture"),
  },
  (table) => [index("looks_character_id_idx").on(table.characterId)],
);

export type Look = typeof looks.$inferSelect;

/** The voice of a character in an extra language. The source language stays on `characters.voice`. */
export const characterVoices = sqliteTable(
  "character_voices",
  {
    characterId: characterId("character_id")
      .notNull()
      .references(() => characters.id, { onDelete: "cascade" }),
    language: text("language", { enum: LANGUAGES }).notNull(),
    voice: text("voice").notNull(),
  },
  (table) => [primaryKey({ columns: [table.characterId, table.language] })],
);
