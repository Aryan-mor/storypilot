import { asc, desc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { Database } from "../database";
import type { StoryId } from "../stories/story-id";
import { episodeIdSchema, type EpisodeId } from "./episode-id";
import { episodes, type Episode } from "./table";

/** In the order of their numbers. */
export const listEpisodes = (db: Database, storyId: StoryId): Episode[] =>
  db
    .select()
    .from(episodes)
    .where(eq(episodes.storyId, storyId))
    .orderBy(asc(episodes.number))
    .all();

export const findEpisode = (db: Database, id: EpisodeId): Episode | undefined =>
  db.select().from(episodes).where(eq(episodes.id, id)).get();

/** Adds an episode after the last one, in the same language. */
export const insertEpisode = (db: Database, storyId: StoryId): Episode => {
  const last = db
    .select()
    .from(episodes)
    .where(eq(episodes.storyId, storyId))
    .orderBy(desc(episodes.number))
    .limit(1)
    .get();
  const episode = {
    createdAt: new Date(),
    id: episodeIdSchema.parse(randomUUID()),
    idea: null,
    language: last?.language ?? null,
    number: (last?.number ?? 0) + 1,
    storyId,
  };
  db.insert(episodes).values(episode).run();
  return episode;
};

export const describeEpisode = (
  db: Database,
  id: EpisodeId,
  text: Pick<Episode, "idea" | "language">,
): void => {
  db.update(episodes).set(text).where(eq(episodes.id, id)).run();
};

export const deleteEpisode = (db: Database, id: EpisodeId): void => {
  db.delete(episodes).where(eq(episodes.id, id)).run();
};
