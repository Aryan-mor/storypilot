import { z } from "zod";

export const characterIdSchema = z.uuid().brand<"CharacterId">();
export type CharacterId = z.infer<typeof characterIdSchema>;

export const lookIdSchema = z.uuid().brand<"LookId">();
export type LookId = z.infer<typeof lookIdSchema>;
