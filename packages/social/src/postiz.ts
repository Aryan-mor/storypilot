import { openAsBlob } from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { Channel, Platform } from "./channel";

/** An empty address is Postiz Cloud. */
export interface PostizConnection {
  address: string;
  key: string;
}

const CLOUD_API = "https://api.postiz.com/public/v1";
const CLOUD_APP = "https://platform.postiz.com";

/** The pages of Postiz that the user opens. */
export const postizPages = (address: string) => {
  const app = address.replace(/\/+$/, "") || CLOUD_APP;
  return {
    channels: `${app}/launches`,
    post: (id: string) => `${app}/p/${encodeURIComponent(id)}`,
  };
};

/** Postiz answered that it did not do it. After any other error it may have done it. */
export class PostizRefused extends Error {}

const REFUSALS: readonly number[] = [400, 401, 402, 403, 404, 413, 422, 429];
const CALL_TIMEOUT_MS = 60_000;
const UPLOAD_TIMEOUT_MS = 600_000;
const MAX_REASON_LENGTH = 300;

const PLATFORM_OF: Partial<Record<string, Platform>> = {
  instagram: "instagram",
  "instagram-standalone": "instagram",
  youtube: "youtube",
};

const channelsSchema = z.array(
  z.object({
    disabled: z.boolean().nullish(),
    id: z.string(),
    identifier: z.string(),
    name: z.string(),
  }),
);

/** Where the id of the upload is kept in a post, so that it is found again without its files. */
const UPLOAD_MARK = "storypilot_upload";

const settingsSchema = z
  .string()
  .transform((text, context): unknown => {
    try {
      return JSON.parse(text);
    } catch {
      context.addIssue({ code: "custom", message: "not JSON" });
      return z.NEVER;
    }
  })
  .pipe(z.object({ [UPLOAD_MARK]: z.string().optional() }));

const postsSchema = z.object({
  posts: z.array(
    z.object({
      error: z.unknown(),
      id: z.string(),
      integration: z.object({ id: z.string() }),
      publishDate: z.coerce.date(),
      releaseURL: z.string().nullish(),
      settings: z.unknown(),
      state: z.enum(["DRAFT", "ERROR", "PUBLISHED", "QUEUE"]),
    }),
  ),
});

export interface RemotePost {
  channelId: string;
  id: string;
  link: string | null;
  problem: string | null;
  state: z.output<typeof postsSchema>["posts"][number]["state"];
  time: Date;
  /** Undefined when Postiz did not say what the settings of the post are. */
  upload: null | string | undefined;
}

const uploadOf = (settings: unknown): null | string | undefined => {
  const read = settingsSchema.safeParse(settings);
  return read.success ? (read.data[UPLOAD_MARK] ?? null) : undefined;
};

const problemText = (error: unknown): string | null => {
  if (!error) {
    return null;
  }
  return (typeof error === "string" ? error : JSON.stringify(error)).slice(0, MAX_REASON_LENGTH);
};

const mediaSchema = z.object({
  id: z.string(),
  // A bucket address with a trailing slash makes Postiz store `host//file`, which R2 answers with 404.
  path: z.string().transform((value) => value.replaceAll(/(?<!:)\/{2,}/g, "/")),
});

/** An uploaded file. */
export type Media = z.output<typeof mediaSchema>;

export interface NewPost {
  channel: Pick<Channel, "id" | "platform" | "provider">;
  content: string;
  /** The user's own approved cover, already uploaded. Takes priority over `coverMs`. */
  cover?: Media;
  /** Where the frame for the Instagram cover is, without an approved cover. */
  coverMs: number;
  media: Media;
  tags: readonly string[];
  time: Date;
  title: string;
  uploadId: string;
  /** Only for a test. YouTube videos are public otherwise. */
  visibility?: "public" | "unlisted";
}

const settingsOf = ({ channel, tags, title, uploadId, visibility = "public" }: NewPost) => {
  // The "made with AI" label of both platforms.
  // eslint-disable-next-line @typescript-eslint/naming-convention -- Postiz's name
  const shared = { __type: channel.provider, made_with_ai: true, [UPLOAD_MARK]: uploadId };
  if (channel.platform === "instagram") {
    // eslint-disable-next-line @typescript-eslint/naming-convention -- Postiz's name
    return { ...shared, collaborators: [], post_type: "post" };
  }
  return {
    ...shared,
    selfDeclaredMadeForKids: "no",
    tags: tags.map((tag) => ({ label: tag, value: tag })),
    title,
    type: visibility,
  };
};

/** Postiz passes this to Instagram as `cover_url`. Without one, it cuts a frame instead. */
const coverOf = (post: NewPost) =>
  post.cover ? { thumbnail: post.cover.path } : { thumbnailTimestamp: post.coverMs };

/** One channel is one request, because Postiz deletes all posts of a request together. */
const requestOf = (post: NewPost) => ({
  date: post.time.toISOString(),
  posts: [
    {
      integration: { id: post.channel.id },
      settings: settingsOf(post),
      value: [
        {
          content: post.content,
          image: [{ ...post.media, ...coverOf(post) }],
        },
      ],
    },
  ],
  shortLink: false,
  tags: [],
  type: "schedule",
});

export interface PostizClient {
  channels: () => Promise<Channel[]>;
  /** Returns the id of the post. */
  create: (post: NewPost) => Promise<string>;
  /** The next free time slot of a channel. */
  nextSlot: (channelId: string) => Promise<Date>;
  posts: (from: Date, to: Date) => Promise<RemotePost[]>;
  remove: (postId: string) => Promise<void>;
  upload: (file: string, signal: AbortSignal, mediaType?: string) => Promise<Media>;
}

interface Call {
  body?: BodyInit;
  method?: "DELETE" | "GET" | "POST";
  signal?: AbortSignal;
  timeout?: number;
}

export const createPostizClient = ({ address, key }: PostizConnection): PostizClient => {
  const base = address ? `${address.replace(/\/+$/, "")}/api/public/v1` : CLOUD_API;

  const call = async <Schema extends z.ZodType>(
    route: string,
    schema: Schema,
    { body, method = "GET", signal, timeout = CALL_TIMEOUT_MS }: Call = {},
  ): Promise<z.output<Schema>> => {
    const limit = AbortSignal.timeout(timeout);
    const response = await fetch(`${base}${route}`, {
      body,
      headers: {
        Authorization: key,
        ...(typeof body === "string" ? { "Content-Type": "application/json" } : {}),
      },
      method,
      // The key goes only to the address it was saved for.
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, limit]) : limit,
    }).catch((cause: unknown) => {
      throw new Error("Postiz does not answer. Is it running, and is its address right?", {
        cause,
      });
    });
    if (!response.ok) {
      const reason = (await response.text().catch(() => "")).slice(0, MAX_REASON_LENGTH);
      const problem = `Postiz answered ${String(response.status)}. ${reason}`;
      throw REFUSALS.includes(response.status) ? new PostizRefused(problem) : new Error(problem);
    }
    const answer = schema.safeParse(await response.json().catch(() => undefined));
    if (!answer.success) {
      throw new Error("Postiz gave an answer that StoryPilot cannot read.");
    }
    return answer.data;
  };

  return {
    channels: async () => {
      const all = await call("/integrations", channelsSchema);
      return all.flatMap(({ disabled, id, identifier, name }) => {
        const platform = PLATFORM_OF[identifier];
        return platform
          ? [{ id, isOff: disabled === true, name, platform, provider: identifier }]
          : [];
      });
    },
    create: async (post) => {
      const [created] = await call("/posts", z.array(z.object({ postId: z.string() })).min(1), {
        body: JSON.stringify(requestOf(post)),
        method: "POST",
      });
      return z.string().parse(created?.postId);
    },
    nextSlot: async (channelId) => {
      const route = `/find-slot/${encodeURIComponent(channelId)}`;
      const { date } = await call(route, z.object({ date: z.string() }));
      // Postiz means UTC, but does not say so.
      return z.coerce.date().parse(/(?:Z|[+-]\d\d:?\d\d)$/.test(date) ? date : `${date}Z`);
    },
    posts: async (from, to) => {
      const range = new URLSearchParams({
        endDate: to.toISOString(),
        startDate: from.toISOString(),
      });
      const { posts } = await call(`/posts?${range.toString()}`, postsSchema);
      return posts.map((post) => ({
        channelId: post.integration.id,
        id: post.id,
        link: post.releaseURL ?? null,
        problem: problemText(post.error),
        state: post.state,
        time: post.publishDate,
        upload: uploadOf(post.settings),
      }));
    },
    remove: async (postId) => {
      await call(`/posts/${encodeURIComponent(postId)}`, z.unknown(), { method: "DELETE" });
    },
    upload: async (file, signal, mediaType = "video/mp4") => {
      const form = new FormData();
      // Read from the disk while it is sent, because a video is large.
      form.set("file", await openAsBlob(file, { type: mediaType }), path.basename(file));
      return call("/upload", mediaSchema, {
        body: form,
        method: "POST",
        signal,
        timeout: UPLOAD_TIMEOUT_MS,
      });
    },
  };
};
