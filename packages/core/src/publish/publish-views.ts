import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import { findEpisode } from "@packages/db/episodes/query";
import { isFreeState } from "@packages/db/posts/post-states";
import {
  chooseProjectChannels,
  listPosts,
  listPostsWithEpisodes,
  listProjectChannels,
} from "@packages/db/posts/query";
import type { ProjectId } from "@packages/db/projects/project-id";
import { findStory } from "@packages/db/stories/query";
import type { Channel } from "@packages/social/channel";
import type { PostizClient } from "@packages/social/postiz";
import { toProblem } from "../problem";
import { sourceLanguage } from "../scripts/spoken-script";
import { mustEpisodeLanguage } from "../stories/story-languages";
import type { Publisher } from "./publisher";

/** The part of the connection to Postiz that reading and sending posts need. */
export interface PostizAccess {
  client: () => PostizClient;
  isConnected: () => boolean;
}

export interface PublishTools {
  db: Database;
  postiz: PostizAccess;
  publisher: Publisher;
}

/** What asking Postiz brought, besides what it changed in the saved posts. */
export interface Refreshed {
  /** The ids of the channels that are switched off in Postiz. */
  offChannels: string[];
  problem: string;
  /** The next free time of each channel of the project, by its id. */
  slots: Partial<Record<string, Date>>;
}

const channelsOfEpisode = (db: Database, episodeId: EpisodeId) => {
  const episode = findEpisode(db, episodeId);
  const story = episode && findStory(db, episode.storyId);
  return story ? listProjectChannels(db, story.projectId) : [];
};

/** Makes those of the known channels of Postiz the channels of a project. */
export const chooseChannels = (
  db: Database,
  known: readonly Channel[],
  projectId: ProjectId,
  channelIds: readonly string[],
): void => {
  const chosen = known
    .filter(({ id }) => channelIds.includes(id))
    .map(({ id, name, platform }) => ({ channelId: id, name, platform }));
  chooseProjectChannels(db, projectId, chosen);
};

/** Without a language, that of the source script. */
export const readPublishView = (
  { db, postiz, publisher }: PublishTools,
  episodeId: EpisodeId,
  language?: Language,
) => {
  const wanted = language ?? sourceLanguage(db, episodeId);
  mustEpisodeLanguage(db, episodeId, wanted);
  return {
    channels: channelsOfEpisode(db, episodeId),
    isConnected: postiz.isConnected(),
    job: publisher.job(),
    posts: listPosts(db, episodeId, wanted),
  };
};

export const readSchedule = ({ db, postiz }: Pick<PublishTools, "db" | "postiz">) => ({
  isConnected: postiz.isConnected(),
  posts: listPostsWithEpisodes(db).map(({ post, ...episode }) => ({ ...post, ...episode })),
});

/** Asks Postiz about the posts, and for one episode also about its channels. */
export const refreshPosts = async (
  { db, postiz, publisher }: PublishTools,
  episodeId: EpisodeId | undefined,
): Promise<Refreshed> => {
  const result: Refreshed = { offChannels: [], problem: "", slots: {} };
  if (!postiz.isConnected()) {
    return result;
  }
  try {
    await publisher.refresh(episodeId);
    if (!episodeId) {
      return result;
    }
    const client = postiz.client();
    const known = await client.channels();
    result.offChannels = known.filter(({ isOff }) => isOff).map(({ id }) => id);
    for (const { channelId } of channelsOfEpisode(db, episodeId)) {
      const posts = listPosts(db, episodeId).filter((post) => post.channelId === channelId);
      // A channel with a post needs no time, and Postiz limits how often it is asked.
      const needsSlot = posts.length === 0 || posts.every(({ state }) => isFreeState(state));
      if (needsSlot && known.some(({ id }) => id === channelId)) {
        result.slots[channelId] = await client.nextSlot(channelId);
      }
    }
    return result;
  } catch (error) {
    return { ...result, problem: toProblem(error).problem };
  }
};
