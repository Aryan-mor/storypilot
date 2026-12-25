import { and, asc, desc, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { CharacterId, LookId } from "../characters/character-id";
import { listCast } from "../characters/query";
import type { Database } from "../database";
import type { PictureName } from "../pictures/picture-name";
import type { StoryId } from "../stories/story-id";
import { episodeIdSchema, type EpisodeId } from "./episode-id";
import { episodeCharacters, episodeLooks, episodes, type Episode } from "./table";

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

/** Replaces which characters the episode uses. */
export const chooseCast = (
  db: Database,
  episodeId: EpisodeId,
  characterIds: readonly CharacterId[],
): void => {
  db.transaction((tx) => {
    tx.delete(episodeCharacters).where(eq(episodeCharacters.episodeId, episodeId)).run();
    for (const characterId of new Set(characterIds)) {
      tx.insert(episodeCharacters).values({ characterId, episodeId }).run();
    }
  });
};

/** Adds an episode after the last one, in the same language and with the same characters. */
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
  if (last) {
    chooseCast(
      db,
      episode.id,
      listCast(db, last.id).map(({ id }) => id),
    );
  }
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

/** The outfit sheet that the episode uses for each look. */
export const listUsedSheets = (db: Database, episodeId: EpisodeId): Map<LookId, PictureName> =>
  new Map(
    db
      .select()
      .from(episodeLooks)
      .where(eq(episodeLooks.episodeId, episodeId))
      .all()
      .map(({ lookId, picture }) => [lookId, picture]),
  );

/** Remembers the sheet that a shot was drawn from, unless the episode already uses one. */
export const keepUsedSheet = (
  db: Database,
  episodeId: EpisodeId,
  lookId: LookId,
  picture: PictureName,
): void => {
  db.insert(episodeLooks).values({ episodeId, lookId, picture }).onConflictDoNothing().run();
};

/** The shots of this look have to be drawn again afterwards. */
export const replaceUsedSheet = (
  db: Database,
  episodeId: EpisodeId,
  lookId: LookId,
  picture: PictureName,
): void => {
  db.update(episodeLooks)
    .set({ picture })
    .where(and(eq(episodeLooks.episodeId, episodeId), eq(episodeLooks.lookId, lookId)))
    .run();
};
