/**
 * - sending: asked for, and Postiz has not said that it has it.
 * - removed, unsent: Postiz does not have it, so the channel is free.
 * - missing: gone from Postiz, but it may be online.
 */
export const POST_STATES = [
  "sending",
  "waiting",
  "draft",
  "posted",
  "failed",
  "missing",
  "removed",
  "unsent",
] as const;
export type PostState = (typeof POST_STATES)[number];

/** The channel of such a post can get another one. */
export const isFreeState = (state: PostState): boolean => state === "removed" || state === "unsent";

/** Such a post would still go out. */
export const PENDING_STATES = ["sending", "waiting"] as const satisfies readonly PostState[];
