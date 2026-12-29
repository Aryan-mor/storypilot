import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { LANGUAGES } from "../episodes/languages";

/** The narrator voice of an extra language. The source language uses the voice chosen under Connections. */
export const narratorVoices = sqliteTable("narrator_voices", {
  language: text("language", { enum: LANGUAGES }).primaryKey(),
  voice: text("voice").notNull(),
});
