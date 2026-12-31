import type { PictureName } from "@packages/db/pictures/picture-name";
import type { SavedShot } from "@packages/db/scripts/query";
import type { ShotId } from "@packages/db/scripts/script-id";
import { MAX_TAKE_SECONDS } from "@packages/local-video/take-format";
import type { Motion } from "@packages/render/reel";

/** Whether WanGP locks the end frame (`SE`) or only conditions on the start frame (`S`). */
export type ImagePromptMode = "S" | "SE";

export interface ContinuityShot {
  isPicture: boolean;
  motion: Motion;
  picture: PictureName | null;
  shot: SavedShot;
  title: string;
}

export interface ShotContinuity {
  /** The immediately preceding clip in the same continuous shot group, whose last frame starts this one. */
  chainsFrom: { index: number; shotId: ShotId; title: string } | null;
  /** Consistent across every clip in the same continuous shot group: never mixes `S` and `SE`. */
  mode: ImagePromptMode;
}

export const CLOSED_OR_KISSING_PICTURE_MESSAGE =
  "A talking clip cannot start or end on a closed-mouth or kissing picture. Use a separated, speaking-ready picture or switch this shot to silent.";

const CLOSED_OR_KISSING_PATTERN =
  /\b(?:kiss(?:es|ing|ed)?|lips\s+(?:pressed|closed|shut|sealed|together)|mouths?\s+(?:closed|shut|sealed)|closed[- ]mouth)\b/i;

/** True when a picture description shows a kiss or closed/pressed lips unsuitable as talking endpoints. */
export const isClosedOrKissingPicture = (description: string): boolean =>
  CLOSED_OR_KISSING_PATTERN.test(description);

/** Returns a problem message when a talking clip would start or end on a kissing or closed-mouth picture. */
export const checkTalkingPicture = (pictureDescription: string): string | null =>
  isClosedOrKissingPicture(pictureDescription) ? CLOSED_OR_KISSING_PICTURE_MESSAGE : null;

const sameCrop = (a: SavedShot, b: SavedShot): boolean =>
  a.framing === b.framing &&
  a.cropX === b.cropX &&
  a.cropY === b.cropY &&
  a.cropZoom === b.cropZoom;

/** True when two shots share the exact same source image and framing/crop. */
export const sameShotFrame = (
  a: Pick<ContinuityShot, "isPicture" | "picture" | "shot">,
  b: Pick<ContinuityShot, "isPicture" | "picture" | "shot">,
): boolean =>
  !a.isPicture &&
  !b.isPicture &&
  a.picture !== null &&
  a.picture === b.picture &&
  sameCrop(a.shot, b.shot);

/**
 * Assigns each shot a WanGP image mode (`S` or `SE`) and optional chaining source.
 * Consecutive clips sharing the same picture and crop form one group: they never mix `S` and `SE`,
 * and every clip after the first starts from the previous clip's last frame.
 */
export const planShotContinuity = (shots: readonly ContinuityShot[]): ShotContinuity[] => {
  const result: ShotContinuity[] = shots.map(() => ({ chainsFrom: null, mode: "SE" }));
  let start = 0;
  while (start < shots.length) {
    const first = shots[start];
    if (!first || first.isPicture || first.picture === null) {
      start += 1;
      continue;
    }
    let end = start + 1;
    while (end < shots.length) {
      const candidate = shots[end];
      if (!candidate || !sameShotFrame(first, candidate)) {
        break;
      }
      end += 1;
    }
    const group = shots.slice(start, end);
    // Lock the whole group to SE when any clip is static, avoiding S/SE mixing and drift jumps.
    const mode: ImagePromptMode = group.some(({ motion }) => motion === "static") ? "SE" : "S";
    for (let index = start; index < end; index += 1) {
      const prev = index > start ? shots[index - 1] : undefined;
      result[index] = {
        chainsFrom: prev ? { index: index - 1, shotId: prev.shot.id, title: prev.title } : null,
        mode,
      };
    }
    start = end;
  }
  return result;
};

/**
 * True when consecutive talking clips share the same frame and fit together in one WanGP clip.
 * Keeping them together avoids splitting an exchange into repeated endpoint loops.
 */
export const canMergeTalkingShots = (
  shots: readonly (ContinuityShot & { isTalking: boolean; seconds: number })[],
  maxSeconds = MAX_TAKE_SECONDS,
): boolean => {
  if (shots.length < 2) {
    return false;
  }
  const [first] = shots;
  if (!first?.isTalking) {
    return false;
  }
  const totalSeconds = shots.reduce((sum, item) => sum + item.seconds, 0);
  if (totalSeconds > maxSeconds) {
    return false;
  }
  return shots.every((item) => item.isTalking && sameShotFrame(first, item));
};
