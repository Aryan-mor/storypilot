import type { Problem } from "@packages/core/problem";
import type { VideoJob, VideoState } from "@packages/core/video/video-maker";

export type { VideoJob, VideoState } from "@packages/core/video/video-maker";

/** Making and watching the video of an episode. Each call takes an episode id, never a path. */
export interface VideoApi {
  make: (episodeId: string) => Promise<Problem | { ok: true }>;
  /** Returns a function that stops listening. */
  onState: (onChange: (job: VideoJob) => void) => () => void;
  open: (episodeId: string) => Promise<Problem | { ok: true; video: Uint8Array<ArrayBuffer> }>;
  read: (episodeId: string) => Promise<VideoState>;
  /** Shows the file in the file manager of the system. */
  show: (episodeId: string) => Promise<Problem | { ok: true }>;
  stop: () => Promise<void>;
}
