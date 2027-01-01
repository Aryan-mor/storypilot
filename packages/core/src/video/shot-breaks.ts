import type { SavedScene, SavedShot } from "@packages/db/scripts/query";
import { sameWords } from "../scripts/same-words";

export const flashbackOf = (
  scene: SavedScene,
  shot: SavedShot,
): { caption: string; isFlashback: boolean } => {
  const isFlashback = shot.isFlashback || scene.isFlashback;
  const caption = isFlashback
    ? (shot.isFlashback ? shot.flashbackCaption : "") ||
      (scene.isFlashback ? scene.flashbackCaption : "")
    : "";
  return { caption, isFlashback };
};

export interface ShotEntry {
  scene: SavedScene;
  shot: SavedShot;
}

/** A new place or a new time of day dips to black, except around a flashback, which has its own look. */
export const isDipBefore = (previous: ShotEntry | undefined, current: ShotEntry): boolean => {
  if (!previous || previous.scene.id === current.scene.id) {
    return false;
  }
  if (flashbackOf(previous.scene, previous.shot).isFlashback) {
    return false;
  }
  if (flashbackOf(current.scene, current.shot).isFlashback) {
    return false;
  }
  return (
    !sameWords(previous.scene.place, current.scene.place) ||
    !sameWords(previous.scene.time, current.scene.time)
  );
};
