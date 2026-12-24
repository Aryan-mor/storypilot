import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { brandedText } from "../branded-text";
import { projectIdSchema } from "./project-id";

export const projectId = brandedText(projectIdSchema);

export const projects = sqliteTable("projects", {
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  id: projectId("id").primaryKey(),
  name: text("name").notNull(),
});

export type Project = typeof projects.$inferSelect;
