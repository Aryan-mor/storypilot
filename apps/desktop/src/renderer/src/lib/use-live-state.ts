import { useEffect, useState } from "react";

interface LiveSource<State> {
  onState: (onChange: (state: State) => void) => () => void;
  read: () => Promise<State>;
}

/** Follows something that the main process reports. `source` must stay the same object. */
export const useLiveState = <State>(savedState: State, source: LiveSource<State>): State => {
  const [state, setState] = useState(savedState);

  useEffect(() => {
    const show = (next: State): void => {
      setState(() => next);
    };
    const stop = source.onState(show);
    // It may have changed between loading the page and listening.
    void source.read().then(show);
    return stop;
  }, [source]);

  return state;
};
