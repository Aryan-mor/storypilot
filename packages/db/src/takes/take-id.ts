import { z } from "zod";

export const takeIdSchema = z.uuid().brand<"TakeId">();
export type TakeId = z.infer<typeof takeIdSchema>;
