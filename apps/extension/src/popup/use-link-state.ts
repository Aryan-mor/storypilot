import { useEffect, useState } from "react";
import type { LinkState } from "../link/link-state";
import { askToConnect, readLinkState, watchLinkState } from "./background-api";

/** Undefined until the background worker has answered. */
export const useLinkState = (): LinkState | undefined => {
  const [state, setState] = useState<LinkState>();

  useEffect(() => {
    const stop = watchLinkState(setState);
    void askToConnect().then(readLinkState).then(setState);
    return stop;
  }, []);

  return state;
};
