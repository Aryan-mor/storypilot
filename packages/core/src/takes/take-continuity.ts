import type { CharacterId } from "@packages/db/characters/character-id";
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

/** Screen side assigned to a character within a continuous sequence or shot. */
export type ScreenPosition = "center" | "left" | "right";

export interface PositionedCharacter {
  name: string;
  position: ScreenPosition;
}

export interface FixedPositionIssue {
  character: string;
  from: ScreenPosition;
  sequenceId: string;
  to: ScreenPosition;
}

export const CLOSED_OR_KISSING_PICTURE_MESSAGE =
  "A talking clip cannot start or end on a closed-mouth or kissing picture. Use a separated, speaking-ready picture or switch this shot to silent.";

const CLOSED_OR_KISSING_PATTERN =
  /\b(?:kiss(?:es|ing|ed)?|lips\s+(?:pressed|closed|shut|sealed|together|tightly\s+closed)|mouths?\s+(?:closed|shut|sealed|tightly\s+closed)|closed[- ]mouth|presses?\s+(?:her|his|their)\s+lips)\b/i;

/** True when a picture description shows a kiss or closed/pressed lips unsuitable as talking endpoints. */
export const isClosedOrKissingPicture = (description: string): boolean =>
  CLOSED_OR_KISSING_PATTERN.test(description);

/** Returns a problem message when a talking clip would start or end on a kissing or closed-mouth picture. */
export const checkTalkingPicture = (pictureDescription: string): string | null =>
  isClosedOrKissingPicture(pictureDescription) ? CLOSED_OR_KISSING_PICTURE_MESSAGE : null;

/**
 * Checks that no character swaps left/center/right position across shots in the same group.
 * Groups are keyed by scene/location continuity (caller passes `groupKey` per continuous block).
 */
export const checkFixedPositions = (
  shots: readonly {
    characters: readonly PositionedCharacter[];
    groupKey: string;
    sequenceId: string;
  }[],
): FixedPositionIssue[] => {
  const seen = new Map<string, Map<string, ScreenPosition>>();
  const issues: FixedPositionIssue[] = [];
  for (const shot of shots) {
    let group = seen.get(shot.groupKey);
    if (!group) {
      group = new Map<string, ScreenPosition>();
      seen.set(shot.groupKey, group);
    }
    for (const { name, position } of shot.characters) {
      const key = name.trim().toLowerCase();
      if (key === "") {
        continue;
      }
      const previous = group.get(key);
      if (previous !== undefined && previous !== position) {
        issues.push({ character: name, from: previous, sequenceId: shot.sequenceId, to: position });
      } else if (previous === undefined) {
        group.set(key, position);
      }
    }
  }
  return issues;
};

/** Splits a continuous sequence duration into balanced clip lengths, each at most `maxSeconds`. */
export const splitSequenceDuration = (
  durationSec: number,
  maxSeconds = MAX_TAKE_SECONDS,
): number[] => {
  if (durationSec <= 0) {
    return [];
  }
  if (durationSec <= maxSeconds) {
    return [durationSec];
  }
  const count = Math.ceil(durationSec / maxSeconds);
  const each = Number((durationSec / count).toFixed(3));
  const result = Array.from({ length: count }, () => each);
  const last = result[count - 1];
  if (last !== undefined) {
    const used = each * (count - 1);
    result[count - 1] = Number((durationSec - used).toFixed(3));
  }
  return result;
};

const sameCrop = (a: SavedShot, b: SavedShot): boolean =>
  a.framing === b.framing &&
  a.cropX === b.cropX &&
  a.cropY === b.cropY &&
  a.cropZoom === b.cropZoom;

const speakersOf = ({ lines }: SavedShot): ReadonlySet<CharacterId | null> =>
  new Set(lines.map(({ speaker }) => speaker));

/** A shot that cuts to another speaker is a new shot, not the next clip of the same one. */
const isOtherSpeaker = (a: SavedShot, b: SavedShot): boolean => {
  const [first, second] = [speakersOf(a), speakersOf(b)];
  return (
    first.size > 0 &&
    second.size > 0 &&
    (first.size !== second.size || [...first].some((speaker) => !second.has(speaker)))
  );
};

/** True when two shots share the exact same source image and framing/crop, and the same speakers. */
export const sameShotFrame = (
  a: Pick<ContinuityShot, "isPicture" | "picture" | "shot">,
  b: Pick<ContinuityShot, "isPicture" | "picture" | "shot">,
): boolean =>
  !a.isPicture &&
  !b.isPicture &&
  a.picture !== null &&
  a.picture === b.picture &&
  sameCrop(a.shot, b.shot) &&
  !isOtherSpeaker(a.shot, b.shot);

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
