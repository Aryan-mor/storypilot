import { z } from "zod";
import type { Problem } from "@packages/core/problem";
import { MAX_NOTES_LENGTH } from "@packages/core/publish/publish-limits";
import type { PublishJob } from "@packages/core/publish/publisher";
import { postTextSchema } from "@packages/core/publish/text-schema";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { LANGUAGES } from "@packages/db/episodes/languages";
import type { EpisodePost, ProjectChannel } from "@packages/db/posts/table";
import { projectIdSchema } from "@packages/db/projects/project-id";
import { apiKeySchema, baseUrlSchema } from "@packages/services/fields";
import type { Channel } from "@packages/social/channel";

export type { PublishJob } from "@packages/core/publish/publisher";
export type { PostState } from "@packages/db/posts/post-states";
export type { EpisodePost, ProjectChannel } from "@packages/db/posts/table";
export type { Channel, Platform } from "@packages/social/channel";

/** An empty address is Postiz Cloud. */
export const postizInputSchema = z.object({
  address: z.union([z.literal(""), baseUrlSchema]),
  key: apiKeySchema,
});
export type PostizInput = z.input<typeof postizInputSchema>;

/** Exactly what the user saw. A time of null means now. */
export const approvalSchema = z.object({
  channels: z.array(z.object({ channelId: z.string(), time: z.date().nullable() })),
  coverMs: z.number().int().nonnegative(),
  episodeId: episodeIdSchema,
  language: z.enum(LANGUAGES),
  text: postTextSchema,
  videoKey: z.string().min(1),
});
export type ApprovalInput = z.input<typeof approvalSchema>;

export const postKeySchema = z.object({
  channelId: z.string(),
  episodeId: episodeIdSchema,
  language: z.enum(LANGUAGES),
});
export type PostKey = z.input<typeof postKeySchema>;

export const openPostSchema = postKeySchema.extend({ where: z.enum(["platform", "postiz"]) });
export type OpenPost = z.input<typeof openPostSchema>;

export const channelChoiceSchema = z.object({
  channelIds: z.array(z.string()),
  projectId: projectIdSchema,
});

export const textWishSchema = z.object({
  episodeId: episodeIdSchema,
  language: z.enum(LANGUAGES).optional(),
  notes: z.string().trim().max(MAX_NOTES_LENGTH).optional(),
});

export const publishReadSchema = z.object({
  episodeId: episodeIdSchema,
  language: z.enum(LANGUAGES).optional(),
});

/** The connection as the UI sees it. It never gets the key. */
export interface PostizView {
  address: string;
  /** The Instagram and YouTube channels that are connected in Postiz. */
  channels: Channel[];
  isConnected: boolean;
  /** Why Postiz could not be asked. */
  problem: string;
}

export interface PublishView {
  /** The channels of the project. */
  channels: ProjectChannel[];
  isConnected: boolean;
  job: PublishJob;
  posts: EpisodePost[];
}

/** What asking Postiz brought, besides what it changed in the saved posts. */
export interface Refreshed {
  /** The ids of the channels that are switched off in Postiz. */
  offChannels: string[];
  problem: string;
  /** The next free time of each channel of the project, by its id. */
  slots: Partial<Record<string, Date>>;
}

export type ScheduledPost = EpisodePost & { number: number; storyId: string; title: string };

export interface ScheduleView {
  isConnected: boolean;
  posts: ScheduledPost[];
}

type Done = Promise<Problem | { ok: true }>;

/** Posting the videos through Postiz. */
export interface PublishApi {
  chooseChannels: (input: z.input<typeof channelChoiceSchema>) => Done;
  connect: (input: PostizInput) => Done;
  /** `isForced` disconnects also while posts wait, which may then still go out. */
  disconnect: (isForced: boolean) => Promise<(Problem & { canForce?: boolean }) | { ok: true }>;
  /** For a post that failed or is gone and is not online. */
  forget: (key: PostKey) => Done;
  onState: (onChange: (job: PublishJob) => void) => () => void;
  /** Opens a post in the browser, where it is out or in Postiz. */
  openPost: (input: OpenPost) => Done;
  /** Opens the page of Postiz where channels are connected. */
  openPostiz: () => Done;
  read: (input: z.input<typeof publishReadSchema>) => Promise<PublishView>;
  readPostiz: () => Promise<PostizView>;
  readProjectChannels: (projectId: string) => Promise<ProjectChannel[]>;
  readSchedule: () => Promise<ScheduleView>;
  refresh: (episodeId?: string) => Promise<Refreshed>;
  /** This is the approval of the user. */
  schedule: (input: ApprovalInput) => Done;
  stop: () => Promise<void>;
  takeBack: (key: PostKey) => Done;
  writeText: (input: z.input<typeof textWishSchema>) => Done;
}
