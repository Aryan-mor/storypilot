import { z } from "zod";
import { BUILT_IN_KINDS, BUILT_IN_WORLDS } from "./worlds";

export const ownWorldIdSchema = z.uuid().brand<"OwnWorldId">();
export type OwnWorldId = z.output<typeof ownWorldIdSchema>;

export const ownKindIdSchema = z.uuid().brand<"OwnKindId">();
export type OwnKindId = z.output<typeof ownKindIdSchema>;

export const worldIdSchema = z.union([z.enum(BUILT_IN_WORLDS), ownWorldIdSchema]);

export const kindSchema = z.union([z.enum(BUILT_IN_KINDS), ownKindIdSchema]);
