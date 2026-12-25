import { z } from "zod";

export const placeIdSchema = z.uuid().brand<"PlaceId">();
export type PlaceId = z.infer<typeof placeIdSchema>;
