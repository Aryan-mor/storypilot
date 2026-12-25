import { z } from "zod";

export const episodeIdSchema = z.uuid().brand<"EpisodeId">();
export type EpisodeId = z.infer<typeof episodeIdSchema>;
