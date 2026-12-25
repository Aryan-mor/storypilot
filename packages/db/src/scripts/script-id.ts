import { z } from "zod";

export const scriptIdSchema = z.uuid().brand<"ScriptId">();
export type ScriptId = z.infer<typeof scriptIdSchema>;

export const scriptPlaceIdSchema = z.uuid().brand<"ScriptPlaceId">();
export type ScriptPlaceId = z.infer<typeof scriptPlaceIdSchema>;

export const sceneIdSchema = z.uuid().brand<"SceneId">();
export type SceneId = z.infer<typeof sceneIdSchema>;

export const shotIdSchema = z.uuid().brand<"ShotId">();
export type ShotId = z.infer<typeof shotIdSchema>;

export const scriptLookIdSchema = z.uuid().brand<"ScriptLookId">();
export type ScriptLookId = z.infer<typeof scriptLookIdSchema>;
