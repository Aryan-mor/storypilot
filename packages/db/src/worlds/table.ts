import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { brandedText } from "../branded-text";
import { pictureNameSchema } from "../pictures/picture-name";
import { ownKindIdSchema, ownWorldIdSchema } from "./world-id";
import { BUILT_IN_WORLDS, MEDIUMS, SUBJECTS, type WorldId } from "./worlds";

const ownWorldId = brandedText(ownWorldIdSchema);
const ownKindId = brandedText(ownKindIdSchema);
const builtInWorld = brandedText(z.enum(BUILT_IN_WORLDS));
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

const kindColumns = () => ({
  body: text("body").notNull(),
  /** Says in words what the outfit picture shows. */
  clothes: text("clothes").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  firstDescription: text("first_description").notNull(),
  id: ownKindId("id").primaryKey(),
  name: text("name").notNull(),
  /** The outfit picture. A sheet of an adult cannot be drawn before there is one. */
  picture: pictureName("picture"),
  subject: text("subject", { enum: SUBJECTS }).notNull().default("adult"),
});

/** The kinds of the worlds of the user. */
export const ownKinds = sqliteTable(
  "world_kinds",
  {
    ...kindColumns(),
    worldId: ownWorldId("world_id")
      .notNull()
      .references(() => ownWorlds.id, { onDelete: "cascade" }),
  },
  (table) => [index("world_kinds_world_id_idx").on(table.worldId)],
);

/** The kinds that the user added to worlds of the app, which have no row to point to. */
export const addedKinds = sqliteTable(
  "built_in_world_kinds",
  { ...kindColumns(), worldId: builtInWorld("world_id").notNull() },
  (table) => [index("built_in_world_kinds_world_id_idx").on(table.worldId)],
);

/** A kind that the user made, in one of their worlds or in one of the app. */
export type OwnKind = Omit<typeof ownKinds.$inferSelect, "worldId"> & { worldId: WorldId };
