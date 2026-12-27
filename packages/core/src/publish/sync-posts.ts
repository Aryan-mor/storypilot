import type { Database } from "@packages/db/database";
import { updatePost } from "@packages/db/posts/query";
import type { EpisodePost } from "@packages/db/posts/table";
import type { PostizClient, RemotePost } from "@packages/social/postiz";

const DAY_MS = 86_400_000;
// Wide, so that a post that was moved in Postiz is not taken for a removed one.
const DAYS_BEFORE = 90;
const DAYS_AFTER = 400;

/** Postiz may still work on a request that ended without an answer. */
export const SETTLE_MS = 60_000;

/** A post that is out has a link, and nothing about it changes anymore. */
const isFinal = ({ link, state }: EpisodePost): boolean => state === "posted" && link !== null;

/** All posts of Postiz around these times, with one question, because it limits how many it takes. */
export const listAround = (
  client: PostizClient,
  times: readonly Date[],
  now: Date,
): Promise<RemotePost[]> => {
  const all = [now, ...times].map((time) => time.getTime());
  return client.posts(
    new Date(Math.min(...all) - DAYS_BEFORE * DAY_MS),
    new Date(Math.max(...all) + DAYS_AFTER * DAY_MS),
  );
};

const stateOf = ({ link, state }: RemotePost): EpisodePost["state"] => {
  switch (state) {
    case "DRAFT": {
      return "draft";
    }
    case "ERROR": {
      return link ? "posted" : "failed";
    }
    case "PUBLISHED": {
      return "posted";
    }
    case "QUEUE": {
      return "waiting";
    }
  }
};

const found = (remote: RemotePost): Partial<EpisodePost> => {
  const state = stateOf(remote);
  return {
    link: remote.link,
    postId: remote.id,
    problem: state === "failed" ? (remote.problem ?? "Postiz could not post it.") : null,
    state,
    time: remote.time,
  };
};

/** What a post that Postiz does not list becomes. */
const gone = (
  post: EpisodePost,
  remote: readonly RemotePost[],
  now: Date,
): Partial<EpisodePost> => {
  switch (post.state) {
    case "draft":
    case "waiting": {
      // Only a post whose time is not over surely never went out.
      return post.time > now
        ? { problem: "Removed in Postiz.", state: "removed" }
        : { problem: "Removed in Postiz. It may be online.", state: "missing" };
    }
    case "failed":
    case "posted": {
      return { problem: "Removed in Postiz. It may be online.", state: "missing" };
    }
    case "sending": {
      const canTell =
        now.getTime() - post.sentAt.getTime() >= SETTLE_MS &&
        !remote.some(
          ({ channelId, upload }) => channelId === post.channelId && upload === undefined,
        );
      return canTell
        ? { problem: "Postiz does not have it, so it was not sent.", state: "unsent" }
        : {};
    }
    case "missing":
    case "removed":
    case "unsent": {
      return {};
    }
  }
};

/** A post is known by its id, or by its channel and upload when the answer with the id was lost. */
const isSame = (post: EpisodePost, remote: RemotePost): boolean =>
  remote.id === post.postId ||
  (remote.channelId === post.channelId && remote.upload === post.uploadId);

/**
 * Takes over what Postiz says about these posts. It throws when Postiz does not answer, and then
 * the last known state stays. `posts` must be read before this is called, because what happens
 * meanwhile must not be overwritten.
 */
export const syncPosts = async (
  db: Database,
  client: PostizClient,
  posts: readonly EpisodePost[],
  now: () => Date,
): Promise<void> => {
  const open = posts.filter((post) => !isFinal(post));
  if (open.length === 0) {
    return;
  }
  const remote = await listAround(
    client,
    open.map(({ time }) => time),
    now(),
  );
  const readAt = now();
  for (const post of open) {
    const match = remote.find((candidate) => isSame(post, candidate));
    const change = match ? found(match) : gone(post, remote, readAt);
    updatePost(db, post, { ...change, readAt });
  }
};
