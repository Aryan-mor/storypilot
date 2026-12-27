import type { Database } from "@packages/db/database";
import { PENDING_STATES } from "@packages/db/posts/post-states";
import { listPosts, updatePost } from "@packages/db/posts/query";

const listPending = (db: Database) =>
  listPosts(db).filter(({ state }) => (PENDING_STATES as readonly string[]).includes(state));

export const hasPendingPosts = (db: Database): boolean => listPending(db).length > 0;

/** An address or key that shows other channels would make every waiting post look removed. */
export const mustShowPendingChannels = (db: Database, channelIds: readonly string[]): void => {
  const hidden = listPending(db).find(({ channelId }) => !channelIds.includes(channelId));
  if (hidden) {
    throw new Error(
      `A post for ${hidden.name} still waits, and this Postiz does not have that channel. Take the post back first.`,
    );
  }
};

/** For when Postiz is gone for good. Its waiting posts may still go out. */
export const releasePendingPosts = (db: Database, now = new Date()): void => {
  for (const post of listPending(db)) {
    updatePost(
      db,
      post,
      post.time > now
        ? { problem: "Postiz was disconnected.", state: "removed" }
        : { problem: "Postiz was disconnected. It may be online.", state: "missing" },
    );
  }
};
