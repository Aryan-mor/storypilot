import { text } from "drizzle-orm/sqlite-core";
import { DEFAULT_WORLD, WORLD_IDS } from "./worlds";

export const worldColumn = () =>
  text("world", { enum: WORLD_IDS }).notNull().default(DEFAULT_WORLD);
