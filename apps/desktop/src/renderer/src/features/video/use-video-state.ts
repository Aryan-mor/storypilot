import { useRouter } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { useLiveState } from "@/lib/use-live-state";
import type { Language } from "@packages/db/episodes/languages";
import type { VideoJob, VideoState } from "../../../../shared/video";

/** Follows the video job, and loads the page again when it changed something. */
export const useVideoJob = (
  episodeId: string,
  saved: VideoState,
  language?: Language,
): VideoJob => {
  const router = useRouter();
  const source = useMemo(
    () => ({
      onState: window.storypilot.video.onState,
      read: async (): Promise<VideoJob> =>
        (await window.storypilot.video.read({ episodeId, language })).job,
    }),
    [episodeId, language],
  );
  const job = useLiveState(saved.job, source);
  // Not on every picture, which would read the whole episode again each time.
  const { state } = job;

  useEffect(() => {
    void router.invalidate();
  }, [router, state]);

  return job;
};
