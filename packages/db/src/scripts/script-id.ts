import { z } from "zod";

export const scriptIdSchema = z.uuid().brand<"ScriptId">();
export type ScriptId = z.infer<typeof scriptIdSchema>;

export const placeIdSchema = z.uuid().brand<"PlaceId">();
export type PlaceId = z.infer<typeof placeIdSchema>;

export const sceneIdSchema = z.uuid().brand<"SceneId">();
export type SceneId = z.infer<typeof sceneIdSchema>;

export const shotIdSchema = z.uuid().brand<"ShotId">();
export type ShotId = z.infer<typeof shotIdSchema>;
