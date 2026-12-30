import { useRouter } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import { useLiveState } from "@/lib/use-live-state";
import type { TakeJob, TakesState } from "../../../../shared/takes";

/** Follows the active shot-video job and reloads the episode when it changes state. */
export const useTakeJob = (episodeId: string, saved: TakesState): TakeJob => {
  const router = useRouter();
  const source = useMemo(
    () => ({
      onState: window.storypilot.takes.onState,
      read: async (): Promise<TakeJob> => (await window.storypilot.takes.read({ episodeId })).job,
    }),
    [episodeId],
  );
  const job = useLiveState(saved.job, source);
  const { state } = job;

  useEffect(() => {
    void router.invalidate();
  }, [router, state]);

  return job;
};
