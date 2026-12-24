import { z } from "zod";

export const characterIdSchema = z.uuid().brand<"CharacterId">();
export type CharacterId = z.infer<typeof characterIdSchema>;
