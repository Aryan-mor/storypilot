import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { brandedText } from "../branded-text";
import { pictureNameSchema } from "../pictures/picture-name";
import { ownKindIdSchema, ownWorldIdSchema } from "./world-id";
import { MEDIUMS } from "./worlds";

const ownWorldId = brandedText(ownWorldIdSchema);
const ownKindId = brandedText(ownKindIdSchema);
const pictureName = brandedText(pictureNameSchema);

/** The worlds that the user made. Those of the app live in code. */
export const ownWorlds = sqliteTable("worlds", {
  background: text("background").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  face: text("face").notNull(),
  id: ownWorldId("id").primaryKey(),
  medium: text("medium", { enum: MEDIUMS }).notNull(),
  name: text("name").notNull(),
  style: text("style").notNull(),
});

export type OwnWorld = typeof ownWorlds.$inferSelect;

export const ownKinds = sqliteTable(
  "world_kinds",
  {
    body: text("body").notNull(),
    /** Says in words what the outfit picture shows. */
    clothes: text("clothes").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    firstDescription: text("first_description").notNull(),
    id: ownKindId("id").primaryKey(),
    name: text("name").notNull(),
    /** The outfit picture. A sheet cannot be drawn before there is one. */
    picture: pictureName("picture"),
    worldId: ownWorldId("world_id")
      .notNull()
      .references(() => ownWorlds.id, { onDelete: "cascade" }),
  },
  (table) => [index("world_kinds_world_id_idx").on(table.worldId)],
);

export type OwnKind = typeof ownKinds.$inferSelect;
