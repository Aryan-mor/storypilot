import { useLiveState } from "@/lib/use-live-state";
import type { PictureState } from "../../../../shared/pictures";

export const usePictureState = (savedState: PictureState): PictureState =>
  useLiveState(savedState, window.storypilot.pictures);
