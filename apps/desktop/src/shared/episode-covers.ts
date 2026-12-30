import { z } from "zod";
import type { Problem } from "@packages/core/problem";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { LANGUAGES } from "@packages/db/episodes/languages";
import { chosenPictureSchema } from "./pictures";

/** The user's own picture, chosen with the file input, for the background of a cover. */
export const UPLOAD_COVER_BACKGROUND_CHANNEL = "episodeCovers:uploadBackground";

export const uploadCoverBackgroundInputSchema = z.object({
  bytes: chosenPictureSchema,
  episodeId: episodeIdSchema,
  language: z.enum(LANGUAGES),
});
export type UploadCoverBackgroundInput = z.input<typeof uploadCoverBackgroundInputSchema>;

export interface EpisodeCoversApi {
  uploadBackground: (input: UploadCoverBackgroundInput) => Promise<Problem | { ok: true }>;
}
