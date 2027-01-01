import { z } from "zod";

export const flowSceneIdSchema = z.uuid().brand<"FlowSceneId">();
export type FlowSceneId = z.infer<typeof flowSceneIdSchema>;

export const flowTakeIdSchema = z.uuid().brand<"FlowTakeId">();
export type FlowTakeId = z.infer<typeof flowTakeIdSchema>;
