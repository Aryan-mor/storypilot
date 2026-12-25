import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { findEpisode } from "@packages/db/episodes/query";
import type { Episode } from "@packages/db/episodes/table";
import { EPISODE_GONE } from "../problem";

export const mustFindEpisode = (db: Database, id: EpisodeId): Episode => {
  const episode = findEpisode(db, id);
  if (!episode) {
    throw new Error(EPISODE_GONE);
  }
  return episode;
};
