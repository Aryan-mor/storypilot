import { useLiveState } from "@/lib/use-live-state";
import type { QueueState } from "../../../../shared/storyboard";

export const useQueueState = (savedState: QueueState): QueueState =>
  useLiveState(savedState, window.storypilot.storyboard);
