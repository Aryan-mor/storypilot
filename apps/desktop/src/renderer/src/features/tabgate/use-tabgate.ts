import { useEffect } from "react";
import { useLiveState } from "@/lib/use-live-state";
import type { TabgateState } from "../../../../shared/tabgate";

const LOOK_EVERY_MS = 5000;

/** The state of tabgate, which is asked again as long as the page is shown. */
export const useTabgate = (savedState: TabgateState): TabgateState => {
  const state = useLiveState(savedState, window.storypilot.tabgate);

  useEffect(() => {
    const timer = setInterval(() => {
      // A change is reported to the listener.
      void window.storypilot.tabgate.read();
    }, LOOK_EVERY_MS);
    return () => {
      clearInterval(timer);
    };
  }, []);

  return state;
};
