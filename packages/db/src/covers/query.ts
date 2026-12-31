import { and, asc, eq } from "drizzle-orm";
import type { Database } from "../database";
import type { EpisodeId } from "../episodes/episode-id";
import type { Language } from "../episodes/languages";
import { episodeCovers, type EpisodeCover } from "./table";

/** One row for each language that has a cover, by language. */
export const listEpisodeCovers = (db: Database, episodeId: EpisodeId): EpisodeCover[] =>
  db
    .select()
    .from(episodeCovers)
    .where(eq(episodeCovers.episodeId, episodeId))
    .orderBy(asc(episodeCovers.language))
    .all();

export const saveEpisodeCover = (db: Database, cover: EpisodeCover): void => {
  db.insert(episodeCovers)
    .values(cover)
    .onConflictDoUpdate({
      set: { badge: cover.badge, headline: cover.headline, imagePrompt: cover.imagePrompt },
      target: [episodeCovers.episodeId, episodeCovers.language],
    })
    .run();
};

export const deleteEpisodeCover = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
): void => {
  db.delete(episodeCovers)
    .where(and(eq(episodeCovers.episodeId, episodeId), eq(episodeCovers.language, language)))
    .run();
};
