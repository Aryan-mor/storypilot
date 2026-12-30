import { and, asc, desc, eq, isNull, notInArray } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import type { CharacterId, LookId } from "../characters/character-id";
import { listCast } from "../characters/query";
import type { Database } from "../database";
import type { PictureName } from "../pictures/picture-name";
import type { PlaceId } from "../places/place-id";
import { listEpisodePlaces } from "../places/query";
import { findStory } from "../stories/query";
import type { StoryId } from "../stories/story-id";
import { episodeIdSchema, type EpisodeId } from "./episode-id";
import { episodeCharacters, episodeLooks, episodePlaces, episodes, type Episode } from "./table";
import { DEFAULT_VISUALS, type Visuals } from "./visuals";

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

/** Replaces which characters the episode uses. One that stays keeps the sheet its shots show. */
export const chooseCast = (
  db: Database,
  episodeId: EpisodeId,
  characterIds: readonly CharacterId[],
): void => {
  db.transaction(() => {
    db.delete(episodeCharacters)
      .where(
        and(
          eq(episodeCharacters.episodeId, episodeId),
          notInArray(episodeCharacters.characterId, [...characterIds]),
        ),
      )
      .run();
    for (const characterId of characterIds) {
      db.insert(episodeCharacters).values({ characterId, episodeId }).onConflictDoNothing().run();
    }
  });
};

export const addEpisodePlace = (db: Database, episodeId: EpisodeId, placeId: PlaceId): void => {
  db.insert(episodePlaces).values({ episodeId, placeId }).onConflictDoNothing().run();
};

/** Replaces which places the episode uses. One that stays keeps the picture its shots show. */
export const chooseEpisodePlaces = (
  db: Database,
  episodeId: EpisodeId,
  placeIds: readonly PlaceId[],
): void => {
  db.transaction(() => {
    db.delete(episodePlaces)
      .where(
        and(
          eq(episodePlaces.episodeId, episodeId),
          notInArray(episodePlaces.placeId, [...placeIds]),
        ),
      )
      .run();
    for (const placeId of placeIds) {
      addEpisodePlace(db, episodeId, placeId);
    }
  });
};

/**
 * Adds an episode after the last one, in the original language of the story and with the same
 * characters, places and kind of visuals.
 */
export const insertEpisode = (db: Database, storyId: StoryId): Episode => {
  const last = db
    .select()
    .from(episodes)
    .where(eq(episodes.storyId, storyId))
    .orderBy(desc(episodes.number))
    .limit(1)
    .get();
  const story = findStory(db, storyId);
  const episode = {
    createdAt: new Date(),
    id: episodeIdSchema.parse(randomUUID()),
    idea: null,
    language: story?.originalLanguage ?? last?.language ?? null,
    number: (last?.number ?? 0) + 1,
    storyId,
    visuals: last?.visuals ?? DEFAULT_VISUALS,
  };
  db.insert(episodes).values(episode).run();
  if (last) {
    chooseCast(
      db,
      episode.id,
      listCast(db, last.id).map(({ id }) => id),
    );
    chooseEpisodePlaces(
      db,
      episode.id,
      listEpisodePlaces(db, last.id).map(({ id }) => id),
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

export const setEpisodeVisuals = (db: Database, id: EpisodeId, visuals: Visuals): void => {
  db.update(episodes).set({ visuals }).where(eq(episodes.id, id)).run();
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

const isInCast = (episodeId: EpisodeId, characterId: CharacterId) =>
  and(eq(episodeCharacters.episodeId, episodeId), eq(episodeCharacters.characterId, characterId));

/** The sheet that the episode uses for each character in their own clothes. */
export const listUsedIdentities = (
  db: Database,
  episodeId: EpisodeId,
): Map<CharacterId, PictureName> =>
  new Map(
    db
      .select()
      .from(episodeCharacters)
      .where(eq(episodeCharacters.episodeId, episodeId))
      .all()
      .flatMap(({ characterId, picture }) => (picture ? [[characterId, picture] as const] : [])),
  );

/** Like `keepUsedSheet`, for a character in their own clothes. */
export const keepUsedIdentity = (
  db: Database,
  episodeId: EpisodeId,
  characterId: CharacterId,
  picture: PictureName,
): void => {
  db.update(episodeCharacters)
    .set({ picture })
    .where(and(isInCast(episodeId, characterId), isNull(episodeCharacters.picture)))
    .run();
};

/** The shots of this character have to be drawn again afterwards. */
export const replaceUsedIdentity = (
  db: Database,
  episodeId: EpisodeId,
  characterId: CharacterId,
  picture: PictureName,
): void => {
  db.update(episodeCharacters).set({ picture }).where(isInCast(episodeId, characterId)).run();
};

/** Remembers the picture that a shot was drawn from, unless the episode already uses one. */
export const keepUsedPlace = (
  db: Database,
  episodeId: EpisodeId,
  placeId: PlaceId,
  picture: PictureName,
): void => {
  db.update(episodePlaces)
    .set({ picture })
    .where(
      and(
        eq(episodePlaces.episodeId, episodeId),
        eq(episodePlaces.placeId, placeId),
        isNull(episodePlaces.picture),
      ),
    )
    .run();
};

/** The shots of this place have to be drawn again afterwards. */
export const replaceUsedPlace = (
  db: Database,
  episodeId: EpisodeId,
  placeId: PlaceId,
  picture: PictureName,
): void => {
  db.update(episodePlaces)
    .set({ picture })
    .where(and(eq(episodePlaces.episodeId, episodeId), eq(episodePlaces.placeId, placeId)))
    .run();
};
