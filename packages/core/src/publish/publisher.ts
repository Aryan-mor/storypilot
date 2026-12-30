import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { Language } from "@packages/db/episodes/languages";
import { isFreeState } from "@packages/db/posts/post-states";
import {
  deletePost,
  findPost,
  listPosts,
  listProjectChannels,
  saveEpisodeText,
  savePost,
  updatePost,
} from "@packages/db/posts/query";
import type { EpisodePost, ProjectChannel } from "@packages/db/posts/table";
import { prependCoverFrame } from "@packages/render/cover-video";
import type { Channel } from "@packages/social/channel";
import { PostizRefused, type Media, type PostizClient } from "@packages/social/postiz";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { toProblem, type Problem } from "../problem";
import { runAbortable } from "../run-abortable";
import { mustFindStory } from "../stories/must-find-story";
import { postContent } from "./publish-limits";
import { listAround, syncPosts } from "./sync-posts";
import type { PostText } from "./text-schema";

/** "Post now" is a post for this long after the upload, so it can be checked like any other. */
const NOW_DELAY_MS = 2 * 60_000;
/** A post this close to its time may go out before Postiz hears that it should not. */
const TAKE_BACK_MARGIN_MS = 60_000;

export type PublishJob =
  | {
      canStop: boolean;
      episodeId: EpisodeId;
      state: "working";
      step: "checking" | "sending" | "uploading";
    }
  | { episodeId: EpisodeId; problem: string; state: "failed" }
  | { state: "idle" };

/** Exactly what the user saw and approved. */
export interface Approval {
  channels: readonly { channelId: string; time: Date | null }[];
  coverMs: number;
  episodeId: EpisodeId;
  language: Language;
  text: PostText;
  videoKey: string;
}

export interface PublishVideo {
  isCurrent: boolean;
  key: string;
  path: string;
}

export interface Publisher {
  /** The user says that a post that failed or is gone is not online, which frees its channel. */
  forget: (episodeId: EpisodeId, channelId: string, language: Language) => Promise<void>;
  job: () => PublishJob;
  publish: (approval: Approval) => Problem | { ok: true };
  /** Asks Postiz about all posts, or those of one episode. */
  refresh: (episodeId?: EpisodeId) => Promise<void>;
  /** Only before the first post is created. */
  stop: () => void;
  takeBack: (episodeId: EpisodeId, channelId: string, language: Language) => Promise<void>;
}

interface PublisherOptions {
  client: () => PostizClient;
  /** The approved cover of the episode in this language, if there is one. */
  cover?: (episodeId: EpisodeId, language: Language) => Promise<string | undefined>;
  db: Database;
  now?: () => Date;
  onChange: (job: PublishJob) => void;
  /** Overridable so a test needs no real ffmpeg. */
  prependCover?: typeof prependCoverFrame;
  video: (episodeId: EpisodeId, language: Language) => Promise<PublishVideo | undefined>;
}

const BUSY = "StoryPilot is already scheduling. Wait a moment.";
const TIME_OVER = "Its time is over. Pick another.";

const findPostOrFail = (
  db: Database,
  episodeId: EpisodeId,
  channelId: string,
  language: Language,
): EpisodePost => {
  const post = findPost(db, { channelId, episodeId, language });
  if (!post) {
    throw new Error("There is no such post anymore");
  }
  return post;
};

export const createPublisher = ({
  client,
  cover,
  db,
  now = () => new Date(),
  onChange,
  prependCover = prependCoverFrame,
  video,
}: PublisherOptions): Publisher => {
  let job: PublishJob = { state: "idle" };
  let cancel: (() => void) | undefined;
  /** The posts whose request is under way, which a check must leave alone. */
  const inFlight = new Set<string>();

  const show = (next: PublishJob): void => {
    job = next;
    onChange(next);
  };

  const end = (next: PublishJob): void => {
    cancel = undefined;
    show(next);
  };

  const keyOf = (episodeId: EpisodeId, channelId: string, language: Language): string =>
    `${episodeId} ${channelId} ${language}`;

  const refresh = async (episodeId?: EpisodeId): Promise<void> => {
    const posts = listPosts(db, episodeId).filter(
      (post) => !inFlight.has(keyOf(post.episodeId, post.channelId, post.language)),
    );
    if (posts.length > 0) {
      await syncPosts(db, client(), posts, now);
    }
  };

  /** The chosen channels of the project, each with its time. Refuses what has a post already. */
  const chooseFree = ({ channels, episodeId, language }: Approval) => {
    const story = mustFindStory(db, mustFindEpisode(db, episodeId).storyId);
    const ofProject = listProjectChannels(db, story.projectId);
    return channels.map(({ channelId, time }) => {
      const channel = ofProject.find((candidate) => candidate.channelId === channelId);
      if (!channel) {
        throw new Error("The channels of the project changed. Look again, then schedule.");
      }
      const post = findPost(db, { channelId, episodeId, language });
      if (post && !isFreeState(post.state)) {
        throw new Error(`${channel.name} already has a post of this episode`);
      }
      return { channel, time };
    });
  };

  type Chosen = ReturnType<typeof chooseFree>[number];

  const inPostiz = (known: readonly Channel[], { channelId, name }: ProjectChannel): Channel => {
    const channel = known.find(({ id }) => id === channelId);
    if (!channel) {
      throw new Error(`${name} is no longer connected in Postiz`);
    }
    if (channel.isOff) {
      throw new Error(`${name} is switched off in Postiz`);
    }
    return channel;
  };

  interface Upload {
    cover: Media | undefined;
    media: Media;
    postiz: PostizClient;
    uploadId: string;
  }

  const send = async (
    approval: Approval,
    { channel, time }: Chosen,
    target: Channel,
    { cover: uploadedCover, media, postiz, uploadId }: Upload,
  ): Promise<boolean> => {
    const { coverMs, episodeId, language, text, videoKey } = approval;
    mustFindEpisode(db, episodeId);
    const at = time ?? new Date(now().getTime() + NOW_DELAY_MS);
    if (at <= now()) {
      throw new Error(TIME_OVER);
    }
    if (target.platform === "instagram" && !media.path.startsWith("https://")) {
      throw new Error(
        "Instagram fetches the video from Postiz, and its address there is not a public https one. Set up public storage for Postiz, such as R2.",
      );
    }
    const post: EpisodePost = {
      channelId: channel.channelId,
      episodeId,
      language,
      link: null,
      name: channel.name,
      platform: channel.platform,
      postId: null,
      problem: null,
      readAt: null,
      sentAt: now(),
      state: "sending",
      time: at,
      uploadId,
      videoKey,
    };
    const flight = keyOf(episodeId, channel.channelId, language);
    inFlight.add(flight);
    // Saved before the request, so that a lost answer is checked before anything is sent again.
    savePost(db, post);
    try {
      const postId = await postiz.create({
        channel: target,
        content: postContent(text.caption, text.hashtags),
        cover: uploadedCover,
        coverMs,
        media,
        tags: text.hashtags.map((tag) => tag.slice(1)),
        time: at,
        title: text.title,
        uploadId,
      });
      updatePost(db, post, { postId, readAt: now(), state: "waiting" });
      return true;
    } catch (error) {
      if (error instanceof PostizRefused) {
        deletePost(db, post);
        throw error;
      }
      // It may have the post, so this is not a failure. The row of the post says what to do.
      updatePost(db, post, {
        problem: "Postiz did not answer. Refresh in a minute to see whether it has the post.",
        sentAt: now(),
      });
      return false;
    } finally {
      inFlight.delete(flight);
    }
  };

  /**
   * Uploads the approved cover on its own, so Postiz can set it as the Instagram cover. Falls
   * back to a copy of the video with the cover as a very short first frame, when Postiz refuses
   * to take a picture on its own. Never changes the file that was approved.
   */
  const uploadWithCover = async (
    postiz: PostizClient,
    file: PublishVideo,
    coverPath: string,
    signal: AbortSignal,
  ): Promise<{ cover: Media | undefined; media: Media }> => {
    try {
      const uploadedCover = await postiz.upload(coverPath, signal, "image/png");
      return { cover: uploadedCover, media: await postiz.upload(file.path, signal) };
    } catch (error) {
      if (!(error instanceof PostizRefused)) {
        throw error;
      }
      const workDir = await mkdtemp(path.join(tmpdir(), "storypilot-publish-"));
      try {
        const merged = path.join(workDir, "with-cover.mp4");
        await prependCover(file.path, coverPath, merged, { signal });
        return { cover: undefined, media: await postiz.upload(merged, signal) };
      } finally {
        await rm(workDir, { force: true, recursive: true });
      }
    }
  };

  const run = async (approval: Approval, signal: AbortSignal): Promise<string> => {
    const { episodeId, language, videoKey } = approval;
    // A post that arrived late at Postiz is found before anything is sent again.
    await refresh(episodeId);
    const chosen = chooseFree(approval);
    const file = await video(episodeId, language);
    if (!file?.isCurrent || file.key !== videoKey) {
      throw new Error("The video changed. Look at it again, then schedule.");
    }
    const coverPath = await cover?.(episodeId, language);
    const postiz = client();
    const known = await postiz.channels();
    const targets = chosen.map((choice) => ({ choice, target: inPostiz(known, choice.channel) }));
    signal.throwIfAborted();
    show({ canStop: true, episodeId, state: "working", step: "uploading" });
    const { cover: uploadedCover, media } = coverPath
      ? await uploadWithCover(postiz, file, coverPath, signal)
      : { cover: undefined, media: await postiz.upload(file.path, signal) };
    signal.throwIfAborted();
    show({ canStop: false, episodeId, state: "working", step: "sending" });
    const upload = { cover: uploadedCover, media, postiz, uploadId: randomUUID() };
    const sent: string[] = [];
    const failed: string[] = [];
    for (const { choice, target } of targets) {
      try {
        if (await send(approval, choice, target, upload)) {
          sent.push(choice.channel.name);
        }
      } catch (error) {
        failed.push(`${choice.channel.name}: ${toProblem(error).problem}`);
      }
    }
    if (failed.length === 0) {
      return "";
    }
    const done = sent.length > 0 ? `Scheduled: ${sent.join(", ")}. ` : "";
    return `${done}Not scheduled: ${failed.join(" ")}`;
  };

  return {
    forget: async (episodeId, channelId, language) => {
      // Best effort: Postiz may be gone for good.
      await refresh(episodeId).catch(() => undefined);
      const post = findPostOrFail(db, episodeId, channelId, language);
      if (post.state !== "failed" && post.state !== "missing") {
        throw new Error("This post changed. Look at it again.");
      }
      deletePost(db, post);
    },
    job: () => job,
    publish: (approval) => {
      if (cancel) {
        return { ok: false, problem: BUSY };
      }
      const { channels, episodeId } = approval;
      if (channels.length === 0) {
        return { ok: false, problem: "Choose a channel" };
      }
      if (channels.some(({ time }) => time !== null && time <= now())) {
        return { ok: false, problem: TIME_OVER };
      }
      chooseFree(approval);
      // What the user saw is also what is kept.
      saveEpisodeText(db, episodeId, approval.language, {
        ...approval.text,
        coverMs: approval.coverMs,
      });
      show({ canStop: true, episodeId, state: "working", step: "checking" });
      cancel = runAbortable(
        (signal) => run(approval, signal),
        (problem) => {
          end(problem ? { episodeId, problem, state: "failed" } : { state: "idle" });
        },
        (problem) => {
          end({ episodeId, problem, state: "failed" });
        },
      );
      return { ok: true };
    },
    refresh,
    stop: () => {
      if (cancel && job.state === "working" && job.canStop) {
        cancel();
        end({ state: "idle" });
      }
    },
    takeBack: async (episodeId, channelId, language) => {
      await refresh(episodeId);
      const post = findPostOrFail(db, episodeId, channelId, language);
      if (isFreeState(post.state)) {
        return;
      }
      const { postId, state } = post;
      if ((state !== "waiting" && state !== "draft") || !postId) {
        throw new Error("This post no longer waits, so it cannot be taken back");
      }
      if (state === "waiting" && post.time.getTime() - now().getTime() < TAKE_BACK_MARGIN_MS) {
        throw new Error("This post is going out right now, so it cannot be taken back");
      }
      const postiz = client();
      // What counts is whether it is still there afterwards, not what Postiz answers here.
      const failure = await postiz.remove(postId).catch((error: unknown) => error);
      const left = await listAround(postiz, [post.time], now());
      if (left.some(({ id }) => id === postId)) {
        throw new Error("Postiz did not delete it. Try again.", { cause: failure });
      }
      deletePost(db, post);
    },
  };
};
