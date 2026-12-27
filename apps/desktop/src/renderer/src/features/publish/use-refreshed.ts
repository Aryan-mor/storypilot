import { useCallback, useEffect, useState } from "react";
import type { Refreshed } from "../../../../shared/publish";

const NOTHING: Refreshed = { offChannels: [], problem: "", slots: {} };

/** Asks Postiz when the view opens and on `refresh`, never in the background. */
export const useRefreshed = (
  isOpen: boolean,
  episodeId: string | undefined,
  onChanged: () => Promise<void>,
) => {
  const [refreshed, setRefreshed] = useState(NOTHING);
  const [isAsking, setIsAsking] = useState(false);

  const ask = useCallback(
    (): Promise<void> =>
      window.storypilot.publish.refresh(episodeId).then((next) => {
        setRefreshed(next);
        return onChanged();
      }),
    [episodeId, onChanged],
  );

  useEffect(() => {
    if (isOpen) {
      void ask();
    }
  }, [ask, isOpen]);

  const refresh = async (): Promise<void> => {
    setIsAsking(true);
    await ask();
    setIsAsking(false);
  };

  return { isAsking, refresh, refreshed };
};
