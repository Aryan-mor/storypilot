import { useEffect, useState } from "react";
import type { PictureState } from "../../../../shared/pictures";

export const usePictureState = (savedState: PictureState): PictureState => {
  const [state, setState] = useState(savedState);

  useEffect(() => {
    const stop = window.storypilot.pictures.onState(setState);
    // It may have changed between loading the page and listening.
    void window.storypilot.pictures.read().then(setState);
    return stop;
  }, []);

  return state;
};
