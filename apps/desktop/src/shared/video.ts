import { z } from "zod";
import type { Problem } from "@packages/core/problem";
import type { VideoJob, VideoState } from "@packages/core/video/video-maker";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { LANGUAGES } from "@packages/db/episodes/languages";

export type { VideoJob, VideoState } from "@packages/core/video/video-maker";

export const videoInputSchema = z.object({
  episodeId: episodeIdSchema,
  language: z.enum(LANGUAGES).optional(),
});
export type VideoInput = z.input<typeof videoInputSchema>;

/** Making and watching the video of an episode. Each call takes an episode id, never a path. */
export interface VideoApi {
  make: (input: VideoInput) => Promise<Problem | { ok: true }>;
  /** Returns a function that stops listening. */
  onState: (onChange: (job: VideoJob) => void) => () => void;
  open: (input: VideoInput) => Promise<Problem | { ok: true; video: Uint8Array<ArrayBuffer> }>;
  read: (input: VideoInput) => Promise<VideoState>;
  /** Shows the file in the file manager of the system. */
  show: (input: VideoInput) => Promise<Problem | { ok: true }>;
  stop: () => Promise<void>;
}
