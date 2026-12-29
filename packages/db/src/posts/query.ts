import { and, asc, eq, inArray } from "drizzle-orm";
import type { Database } from "../database";
import type { EpisodeId } from "../episodes/episode-id";
import type { Language } from "../episodes/languages";
import { episodes } from "../episodes/table";
import type { ProjectId } from "../projects/project-id";
import { stories } from "../stories/table";
import { PENDING_STATES } from "./post-states";
import { episodePosts, episodeTexts, projectChannels, type EpisodePost } from "./table";

export const listProjectChannels = (db: Database, projectId: ProjectId) =>
  db
    .select()
    .from(projectChannels)
    .where(eq(projectChannels.projectId, projectId))
    .orderBy(asc(projectChannels.platform), asc(projectChannels.name))
    .all();

export const chooseProjectChannels = (
  db: Database,
  projectId: ProjectId,
  channels: readonly Omit<typeof projectChannels.$inferInsert, "projectId">[],
): void => {
  db.transaction((tx) => {
    tx.delete(projectChannels).where(eq(projectChannels.projectId, projectId)).run();
    for (const channel of channels) {
      tx.insert(projectChannels)
        .values({ ...channel, projectId })
        .run();
    }
  });
};

export const findEpisodeText = (db: Database, episodeId: EpisodeId, language: Language) =>
  db
    .select()
    .from(episodeTexts)
    .where(and(eq(episodeTexts.episodeId, episodeId), eq(episodeTexts.language, language)))
    .get();

/** Keeps the cover frame that is saved, unless a new one is given. */
export const saveEpisodeText = (
  db: Database,
  episodeId: EpisodeId,
  language: Language,
  text: Omit<typeof episodeTexts.$inferInsert, "coverMs" | "episodeId" | "language"> & {
    coverMs?: number;
  },
): void => {
  db.insert(episodeTexts)
    .values({ coverMs: 0, ...text, episodeId, language })
    .onConflictDoUpdate({
      set: text,
      target: [episodeTexts.episodeId, episodeTexts.language],
    })
    .run();
};

const oneOf = ({
  channelId,
  episodeId,
  language,
}: Pick<EpisodePost, "channelId" | "episodeId" | "language">) =>
  and(
    eq(episodePosts.episodeId, episodeId),
    eq(episodePosts.channelId, channelId),
    eq(episodePosts.language, language),
  );

/** All posts, or those of one episode, by their time. */
export const listPosts = (
  db: Database,
  episodeId?: EpisodeId,
  language?: Language,
): EpisodePost[] =>
  db
    .select()
    .from(episodePosts)
    .where(
      and(
        episodeId ? eq(episodePosts.episodeId, episodeId) : undefined,
        language ? eq(episodePosts.language, language) : undefined,
      ),
    )
    .orderBy(asc(episodePosts.time), asc(episodePosts.name))
    .all();

/** All posts with the story and the episode that they are of. */
export const listPostsWithEpisodes = (db: Database) =>
  db
    .select({
      number: episodes.number,
      post: episodePosts,
      storyId: stories.id,
      title: stories.title,
    })
    .from(episodePosts)
    .innerJoin(episodes, eq(episodes.id, episodePosts.episodeId))
    .innerJoin(stories, eq(stories.id, episodes.storyId))
    .orderBy(asc(episodePosts.time), asc(episodePosts.name))
    .all();

export const findPost = (
  db: Database,
  key: Pick<EpisodePost, "channelId" | "episodeId" | "language">,
): EpisodePost | undefined => db.select().from(episodePosts).where(oneOf(key)).get();

export const savePost = (db: Database, post: EpisodePost): void => {
  db.insert(episodePosts)
    .values(post)
    .onConflictDoUpdate({
      set: post,
      target: [episodePosts.episodeId, episodePosts.channelId, episodePosts.language],
    })
    .run();
};

/** Changes a post only when it is still as `seen`, because it can change while Postiz answers. */
export const updatePost = (db: Database, seen: EpisodePost, change: Partial<EpisodePost>): void => {
  db.update(episodePosts)
    .set(change)
    .where(
      and(
        oneOf(seen),
        eq(episodePosts.uploadId, seen.uploadId),
        eq(episodePosts.state, seen.state),
        eq(episodePosts.sentAt, seen.sentAt),
      ),
    )
    .run();
};

export const deletePost = (
  db: Database,
  key: Pick<EpisodePost, "channelId" | "episodeId" | "language">,
): void => {
  db.delete(episodePosts).where(oneOf(key)).run();
};

export const hasPendingPost = (db: Database, episodeIds: readonly EpisodeId[]): boolean =>
  db
    .select()
    .from(episodePosts)
    .where(
      and(
        inArray(episodePosts.episodeId, [...episodeIds]),
        inArray(episodePosts.state, [...PENDING_STATES]),
      ),
    )
    .limit(1)
    .all().length > 0;
