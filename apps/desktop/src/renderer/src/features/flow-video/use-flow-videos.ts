import { useEffect, useState } from "react";
import type { FlowVideoState } from "../../../../shared/flow-video";

/** The scenes of an episode, read again when they or the queue change. */
export const useFlowVideos = (episodeId: string, onChanged: () => Promise<void>) => {
  const [state, setState] = useState<FlowVideoState>();

  useEffect(() => {
    const load = (): void => {
      void window.storypilot.flowVideos.read({ episodeId }).then(setState);
    };
    load();
    return window.storypilot.flowVideos.onChange(() => {
      load();
      // The video of the episode can need less now.
      void onChanged();
    });
  }, [episodeId, onChanged]);

  return state;
};
