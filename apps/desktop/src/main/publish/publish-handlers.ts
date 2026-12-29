import { ipcMain, shell } from "electron";
import type { ChatWriter } from "@packages/core/chat/chat-writer";
import { attempt, toProblem } from "@packages/core/problem";
import type { Publisher, PublishJob } from "@packages/core/publish/publisher";
import { startText } from "@packages/core/publish/write-text";
import { sourceLanguage } from "@packages/core/scripts/spoken-script";
import type { Database } from "@packages/db/database";
import { episodeIdSchema, type EpisodeId } from "@packages/db/episodes/episode-id";
import { findEpisode } from "@packages/db/episodes/query";
import { isFreeState } from "@packages/db/posts/post-states";
import {
  chooseProjectChannels,
  findPost,
  listPosts,
  listPostsWithEpisodes,
  listProjectChannels,
} from "@packages/db/posts/query";
import { projectIdSchema } from "@packages/db/projects/project-id";
import { findStory } from "@packages/db/stories/query";
import { postizPages } from "@packages/social/postiz";
import {
  approvalSchema,
  channelChoiceSchema,
  openPostSchema,
  postizInputSchema,
  postKeySchema,
  publishReadSchema,
  textWishSchema,
  type ProjectChannel,
  type Refreshed,
} from "../../shared/publish";
import {
  CHOOSE_CHANNELS_CHANNEL,
  CONNECT_POSTIZ_CHANNEL,
  DISCONNECT_POSTIZ_CHANNEL,
  FORGET_POST_CHANNEL,
  OPEN_POST_CHANNEL,
  OPEN_POSTIZ_CHANNEL,
  PUBLISH_STATE_CHANNEL,
  READ_POSTIZ_CHANNEL,
  READ_PROJECT_CHANNELS_CHANNEL,
  READ_PUBLISH_CHANNEL,
  READ_SCHEDULE_CHANNEL,
  REFRESH_POSTS_CHANNEL,
  SCHEDULE_POSTS_CHANNEL,
  STOP_PUBLISH_CHANNEL,
  TAKE_BACK_POST_CHANNEL,
  WRITE_TEXT_CHANNEL,
} from "../../shared/publish-channels";
import { sendToWindows } from "../send-to-windows";
import type { PostizLink } from "./postiz-connection";

export const showPublishState = (job: PublishJob): void => {
  sendToWindows(PUBLISH_STATE_CHANNEL, job);
};

interface PublishTools {
  chat: ChatWriter;
  db: Database;
  postiz: PostizLink;
  publisher: Publisher;
}

const channelsOfEpisode = (db: Database, episodeId: EpisodeId): ProjectChannel[] => {
  const episode = findEpisode(db, episodeId);
  const story = episode && findStory(db, episode.storyId);
  return story ? listProjectChannels(db, story.projectId) : [];
};

const mustBeConnected = (postiz: PostizLink): string => {
  const address = postiz.address();
  if (address === undefined) {
    throw new Error("Postiz is not connected");
  }
  return address;
};

/** A running job has no saved posts yet that would guard them. */
const mustBeIdle = (publisher: Publisher): void => {
  if (publisher.job().state === "working") {
    throw new Error("StoryPilot is scheduling. Wait a moment.");
  }
};

/** Asks Postiz about the posts, and for one episode also about its channels. */
const refresh = async (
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

export const registerPublishHandlers = (tools: PublishTools): void => {
  const { chat, db, postiz, publisher } = tools;

  ipcMain.handle(CHOOSE_CHANNELS_CHANNEL, (_event, input: unknown) =>
    attempt(async () => {
      const { channelIds, projectId } = channelChoiceSchema.parse(input);
      const known = await postiz.client().channels();
      const chosen = known
        .filter(({ id }) => channelIds.includes(id))
        .map(({ id, name, platform }) => ({ channelId: id, name, platform }));
      chooseProjectChannels(db, projectId, chosen);
      return { ok: true };
    }),
  );
  ipcMain.handle(CONNECT_POSTIZ_CHANNEL, (_event, input: unknown) =>
    attempt(async () => {
      mustBeIdle(publisher);
      await postiz.connect(postizInputSchema.parse(input));
      return { ok: true };
    }),
  );
  ipcMain.handle(DISCONNECT_POSTIZ_CHANNEL, (_event, isForced: unknown) =>
    attempt(async () => {
      mustBeIdle(publisher);
      return (await postiz.disconnect(isForced === true))
        ? { ok: true }
        : {
            canForce: true,
            ok: false,
            problem: "Posts still wait in Postiz. Take them back first.",
          };
    }),
  );
  ipcMain.handle(FORGET_POST_CHANNEL, (_event, input: unknown) =>
    attempt(async () => {
      const { channelId, episodeId, language } = postKeySchema.parse(input);
      await publisher.forget(episodeId, channelId, language);
      return { ok: true };
    }),
  );
  ipcMain.handle(OPEN_POST_CHANNEL, (_event, input: unknown) =>
    attempt(async () => {
      const { where, ...key } = openPostSchema.parse(input);
      const post = findPost(db, key);
      const url =
        where === "platform"
          ? post?.link
          : post?.postId && postizPages(mustBeConnected(postiz)).post(post.postId);
      // The link is from Postiz, so only a web address may open.
      if (!url || !/^https?:\/\//i.test(url)) {
        throw new Error("There is nothing to open");
      }
      await shell.openExternal(url);
      return { ok: true };
    }),
  );
  ipcMain.handle(OPEN_POSTIZ_CHANNEL, () =>
    attempt(async () => {
      await shell.openExternal(postizPages(mustBeConnected(postiz)).channels);
      return { ok: true };
    }),
  );
  ipcMain.handle(READ_POSTIZ_CHANNEL, postiz.view);
  ipcMain.handle(READ_PROJECT_CHANNELS_CHANNEL, (_event, projectId: unknown) =>
    listProjectChannels(db, projectIdSchema.parse(projectId)),
  );
  ipcMain.handle(READ_PUBLISH_CHANNEL, (_event, input: unknown) => {
    const parsed =
      typeof input === "string"
        ? { episodeId: episodeIdSchema.parse(input), language: undefined }
        : publishReadSchema.parse(input);
    const language = parsed.language ?? sourceLanguage(db, parsed.episodeId);
    return {
      channels: channelsOfEpisode(db, parsed.episodeId),
      isConnected: postiz.isConnected(),
      job: publisher.job(),
      posts: listPosts(db, parsed.episodeId, language),
    };
  });
  ipcMain.handle(READ_SCHEDULE_CHANNEL, () => ({
    isConnected: postiz.isConnected(),
    posts: listPostsWithEpisodes(db).map(({ post, ...episode }) => ({ ...post, ...episode })),
  }));
  ipcMain.handle(REFRESH_POSTS_CHANNEL, (_event, episodeId: unknown) =>
    refresh(tools, episodeId === undefined ? undefined : episodeIdSchema.parse(episodeId)),
  );
  ipcMain.handle(SCHEDULE_POSTS_CHANNEL, (_event, input: unknown) =>
    attempt(() => publisher.publish(approvalSchema.parse(input))),
  );
  ipcMain.handle(STOP_PUBLISH_CHANNEL, publisher.stop);
  ipcMain.handle(TAKE_BACK_POST_CHANNEL, (_event, input: unknown) =>
    attempt(async () => {
      const { channelId, episodeId, language } = postKeySchema.parse(input);
      await publisher.takeBack(episodeId, channelId, language);
      return { ok: true };
    }),
  );
  ipcMain.handle(WRITE_TEXT_CHANNEL, (_event, input: unknown) =>
    attempt(() => {
      const { episodeId, language, notes } = textWishSchema.parse(input);
      return startText({ chat, db }, episodeId, notes, language);
    }),
  );
};
