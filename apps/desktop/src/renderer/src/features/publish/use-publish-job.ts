import { useRouter } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { useLiveState } from "@/lib/use-live-state";
import type { PublishJob, PublishView } from "../../../../shared/publish";

/** Follows the scheduling job, and loads the page again when it changed something. */
export const usePublishJob = (episodeId: string, saved: PublishJob): PublishJob => {
  const router = useRouter();
  const source = useMemo(
    () => ({
      onState: window.storypilot.publish.onState,
      read: async (): Promise<PublishView["job"]> =>
        (await window.storypilot.publish.read({ episodeId })).job,
    }),
    [episodeId],
  );
  const job = useLiveState(saved, source);

  const { state } = job;

  useEffect(() => {
    void router.invalidate();
  }, [router, state]);

  return job;
};
