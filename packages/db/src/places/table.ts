import { index, integer, sqliteTable, text, type AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import { brandedText } from "../branded-text";
import { pictureNameSchema } from "../pictures/picture-name";
import { worldColumn } from "../worlds/world-column";
import { placeIdSchema } from "./place-id";

export const placeId = brandedText(placeIdSchema);
const pictureName = brandedText(pictureNameSchema);

/**
 * The places of the whole app. A project and an episode choose from them. A place after something
 * changed there for good is a place of its own.
 */
export const places = sqliteTable(
  "places",
  {
    /** Empty until the user approves the picture. */
    approvedAt: integer("approved_at", { mode: "timestamp_ms" }),
    /** The place that this one shows after something changed there. It cannot be deleted before. */
    changedFromId: placeId("changed_from_id").references((): AnySQLiteColumn => places.id),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    description: text("description").notNull(),
    /** The picture of the place before that this one was drawn from. */
    drawnFrom: pictureName("drawn_from"),
    id: placeId("id").primaryKey(),
    /** Scripts call a place by its name, so there is only one of each. */
    name: text("name").notNull().unique(),
    /** The newest picture. An older one stays only as a file. */
    picture: pictureName("picture"),
    world: worldColumn(),
  },
  (table) => [index("places_changed_from_id_idx").on(table.changedFromId)],
);

export type Place = typeof places.$inferSelect;
