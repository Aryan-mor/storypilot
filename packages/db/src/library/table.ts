import { integer, sqliteTable } from "drizzle-orm/sqlite-core";
import { brandedText } from "../branded-text";
import { flowProjectPathSchema } from "../stories/google-paths";

/** At most one row, with what the whole library shares. */
export const library = sqliteTable("library", {
  /** The project in Flow where the sheets of all characters are drawn. */
  flowProjectPath: brandedText(flowProjectPathSchema)("flow_project_path").notNull(),
  id: integer("id").primaryKey(),
});
