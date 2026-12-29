import { asc, eq, sql } from "drizzle-orm";
import type { Database } from "../database";
import type { EpisodeId } from "../episodes/episode-id";
import { episodes } from "../episodes/table";
import type { PictureName } from "../pictures/picture-name";
import { episodePictures } from "../storyboard/table";
import type { StoryId } from "./story-id";

export interface Covers {
  episodes: ReadonlyMap<EpisodeId, PictureName>;
  stories: ReadonlyMap<StoryId, PictureName>;
}

/**
 * A picture to show for each story and episode that has one: the first that was drawn. A story
 * takes it from its earliest episode with a picture.
 */
export const listCovers = (db: Database): Covers => {
  const rows = db
    .select({
      episodeId: episodes.id,
      picture: episodePictures.picture,
      storyId: episodes.storyId,
    })
    .from(episodePictures)
    .innerJoin(episodes, eq(episodes.id, episodePictures.episodeId))
    .orderBy(asc(episodes.number), sql`${episodePictures}.rowid`)
    .all();
  // A map keeps the last value of a key, so the rows go in backwards.
  const firstLast = rows.toReversed();
  return {
    episodes: new Map(firstLast.map(({ episodeId, picture }) => [episodeId, picture])),
    stories: new Map(firstLast.map(({ picture, storyId }) => [storyId, picture])),
  };
};
