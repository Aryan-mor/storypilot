import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { z } from "zod";
import { brandedText } from "../branded-text";
import { episodeId, episodes } from "../episodes/table";
import { jsonText } from "../json-text";
import { pictureNameSchema } from "../pictures/picture-name";
import { shotIdSchema } from "../scripts/script-id";
import { flowSceneIdSchema, flowTakeIdSchema } from "./flow-ids";

const flowSceneId = brandedText(flowSceneIdSchema);
const flowTakeId = brandedText(flowTakeIdSchema);
const pictureName = brandedText(pictureNameSchema);

/** "sending" covers all from just before the request leaves until its video is kept. */
export const FLOW_TAKE_STATES = ["queued", "sending", "done", "failed"] as const;
export const FLOW_TAKE_SOURCES = ["flow", "attached"] as const;

/**
 * One clip of an episode, made from a start frame and optionally an end frame. It stands for one or
 * more shots that follow each other. It does not point to the script, so a rewrite keeps it.
 */
export const flowScenes = sqliteTable(
  "flow_scenes",
  {
    endFrame: pictureName("end_frame"),
    episodeId: episodeId("episode_id")
      .notNull()
      .references(() => episodes.id, { onDelete: "cascade" }),
    id: flowSceneId("id").primaryKey(),
    position: integer("position").notNull(),
    prompt: text("prompt").notNull(),
    /** How long the user plans it to be. The clip that comes back can be trimmed to it. */
    seconds: real("seconds").notNull(),
    shotIds: jsonText(z.array(shotIdSchema))("shot_ids").notNull(),
    startFrame: pictureName("start_frame").notNull(),
    /** The clip that the episode's video uses. */
    takeId: flowTakeId("take_id"),
    trimEndMs: integer("trim_end_ms"),
    trimStartMs: integer("trim_start_ms").notNull().default(0),
  },
  (table) => [index("flow_scenes_episode_id_idx").on(table.episodeId)],
);

export type FlowScene = typeof flowScenes.$inferSelect;

/** One request for a clip of a scene, or a file that the user attached. */
export const flowTakes = sqliteTable(
  "flow_takes",
  {
    /** The app id in tabgate that the request was sent with. */
    appId: text("app_id"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    endFrame: pictureName("end_frame"),
    id: flowTakeId("id").primaryKey(),
    /** True once Flow may have got it, which costs credits. */
    isSent: integer("is_sent", { mode: "boolean" }).notNull().default(false),
    problem: text("problem"),
    prompt: text("prompt").notNull(),
    /** The id of the request in tabgate. A request that was certainly not sent gets a new one. */
    requestId: text("request_id").notNull(),
    sceneId: flowSceneId("scene_id")
      .notNull()
      .references(() => flowScenes.id, { onDelete: "cascade" }),
    source: text("source", { enum: FLOW_TAKE_SOURCES }).notNull(),
    startFrame: pictureName("start_frame").notNull(),
    state: text("state", { enum: FLOW_TAKE_STATES }).notNull(),
  },
  (table) => [index("flow_takes_scene_id_idx").on(table.sceneId)],
);

export type FlowTake = typeof flowTakes.$inferSelect;
