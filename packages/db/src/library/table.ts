import { integer, sqliteTable } from "drizzle-orm/sqlite-core";
import { flowProjectPathSchema } from "@packages/protocol/flow-project";
import { brandedText } from "../branded-text";

/** At most one row, with what the whole library shares. */
export const library = sqliteTable("library", {
  /** The project in Flow where the sheets of all characters are drawn. */
  flowProjectPath: brandedText(flowProjectPathSchema)("flow_project_path").notNull(),
  id: integer("id").primaryKey(),
});
