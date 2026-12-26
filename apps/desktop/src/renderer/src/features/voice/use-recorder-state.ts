import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { useLiveState } from "@/lib/use-live-state";
import type { RecorderState } from "../../../../shared/voice";

/** Follows the recorder, and loads the page again when it saved something. */
export const useRecorderState = (savedState: RecorderState): RecorderState => {
  const router = useRouter();
  const state = useLiveState(savedState, window.storypilot.voice);

  useEffect(() => {
    void router.invalidate();
  }, [router, state]);

  return state;
};
