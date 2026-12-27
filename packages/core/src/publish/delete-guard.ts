import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { hasPendingPost } from "@packages/db/posts/query";

/** A deleted episode must not still go out. */
export const mustHaveNoPendingPost = (db: Database, episodeIds: readonly EpisodeId[]): void => {
  if (hasPendingPost(db, episodeIds)) {
    throw new Error(
      "A post of this still waits, so it would go out. Take it back first, on the Publish tab of its episode.",
    );
  }
};
