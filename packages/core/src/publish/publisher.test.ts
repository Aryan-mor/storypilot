import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { insertEpisode } from "@packages/db/episodes/query";
import { chooseProjectChannels, listPosts } from "@packages/db/posts/query";
import { insertProject } from "@packages/db/projects/query";
import { insertStory } from "@packages/db/stories/query";
import { FAKE_KEY, startFakePostiz, type FakePostiz } from "@packages/social/fake-postiz";
import { createPostizClient } from "@packages/social/postiz";
import { runCommand } from "../commands";
import { mustShowPendingChannels, releasePendingPosts } from "./connection-rules";
import { createPublisher, type Approval, type Publisher, type PublishJob } from "./publisher";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");
const TOMORROW = new Date(Date.now() + 86_400_000);
const MINUTE_MS = 60_000;
const TEXT = { caption: "What should she do?", hashtags: ["#a", "#b", "#c"], title: "The letter" };

let db: Database;
let episodeId: EpisodeId;
let fake: FakePostiz;
let folder: string;
let jobs: PublishJob[];
let publisher: Publisher;
let videoKey: string;
let later: number;
let askedLanguage: string | undefined;
let coverPath: string | undefined;
let prependCalls: { cover: string; video: string }[];
let videoFile: string;

const approval = (...channelIds: string[]): Approval => ({
  channels: channelIds.map((channelId) => ({ channelId, time: TOMORROW })),
  coverMs: 1500,
  episodeId,
  language: "en",
  text: TEXT,
  videoKey: "key-1",
});

const publish = async (input: Approval): Promise<PublishJob> => {
  expect(publisher.publish(input)).toEqual({ ok: true });
  await expect.poll(() => publisher.job().state).not.toBe("working");
  return publisher.job();
};

const states = (): string[] =>
  listPosts(db, episodeId).map(({ name, state }) => `${name} ${state}`);

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "publish-"));
  videoFile = path.join(folder, "video.mp4");
  await writeFile(videoFile, "video");
  db = openDatabase(":memory:", MIGRATIONS);
  const project = insertProject(db, "Project");
  episodeId = insertEpisode(db, insertStory(db, project.id, "Story").id).id;
  chooseProjectChannels(db, project.id, [
    { channelId: "ig", name: "Story Gram", platform: "instagram" },
    { channelId: "yt", name: "Story Tube", platform: "youtube" },
  ]);
  fake = await startFakePostiz();
  jobs = [];
  later = 0;
  videoKey = "key-1";
  askedLanguage = undefined;
  coverPath = undefined;
  prependCalls = [];
  publisher = createPublisher({
    client: () => createPostizClient({ address: fake.address, key: FAKE_KEY }),
    cover: () => Promise.resolve(coverPath),
    db,
    now: () => new Date(Date.now() + later),
    onChange: (job) => jobs.push(job),
    prependCover: async (video, cover, output) => {
      prependCalls.push({ cover, video });
      await writeFile(output, "merged");
    },
    video: (_episodeId, language) => {
      askedLanguage = language;
      return Promise.resolve({ isCurrent: true, key: videoKey, path: videoFile });
    },
  });
});

afterEach(async () => {
  closeDatabase(db);
  await fake.close();
  await rm(folder, { force: true, recursive: true });
});

describe("publishing", () => {
  it("sends exactly what the user saw, once for each channel", async () => {
    expect(await publish(approval("ig", "yt"))).toEqual({ state: "idle" });
    expect(askedLanguage).toBe("en");

    expect(states()).toEqual(["Story Gram waiting", "Story Tube waiting"]);
    expect(fake.uploads).toBe(1);
    expect(fake.requests).toHaveLength(2);
    expect(fake.requests[1]).toMatchObject({
      date: TOMORROW.toISOString(),
      posts: [
        {
          integration: { id: "yt" },
          // eslint-disable-next-line @typescript-eslint/naming-convention -- Postiz's name
          settings: { made_with_ai: true, title: "The letter", type: "public" },
          value: [
            {
              content: "What should she do?\n\n#a #b #c",
              image: [{ thumbnailTimestamp: 1500 }],
            },
          ],
        },
      ],
    });
  });

  it("repairs a doubled slash in the address of the video", async () => {
    fake.uploadBase = "https://media.example/";
    await publish(approval("yt"));

    expect(JSON.stringify(fake.requests[0])).toMatch(/"https:\/\/media\.example\/[\w-]+\.mp4"/);
  });

  it("finds a post whose answer was lost, and never makes a second one", async () => {
    fake.failures = ["after"];
    // Not a failure to report, because Postiz may have the post.
    expect(await publish(approval("yt"))).toEqual({ state: "idle" });
    expect(states()).toEqual(["Story Tube sending"]);
    expect(() => publisher.publish(approval("yt"))).toThrow("already has a post");

    await publisher.refresh(episodeId);

    expect(states()).toEqual(["Story Tube waiting"]);
    expect(listPosts(db)[0]?.postId).toBe(fake.posts[0]?.id);
    expect(fake.posts).toHaveLength(1);
  });

  it("waits a minute before it takes a lost post for not sent", async () => {
    fake.failures = ["before"];
    await publish(approval("yt"));
    await publisher.refresh(episodeId);
    expect(states()).toEqual(["Story Tube sending"]);

    later = 2 * MINUTE_MS;
    await publisher.refresh(episodeId);
    expect(states()).toEqual(["Story Tube unsent"]);

    await publish(approval("yt"));
    expect(states()).toEqual(["Story Tube waiting"]);
    expect(fake.posts).toHaveLength(1);
  });

  it("keeps a post as sending when Postiz does not say what its posts carry", async () => {
    fake.failures = ["before"];
    await publish(approval("yt"));
    fake.posts.push({
      error: null,
      id: "other",
      integration: { id: "yt" },
      publishDate: TOMORROW.toISOString(),
      releaseURL: null,
      settings: "",
      state: "QUEUE",
    });
    later = 2 * MINUTE_MS;
    await publisher.refresh(episodeId);

    expect(states()).toEqual(["Story Tube sending"]);
  });

  it("leaves the other channel alone when one is refused", async () => {
    fake.failures = ["refused"];
    const job = await publish(approval("ig", "yt"));

    expect(job).toMatchObject({ state: "failed" });
    expect(job.state === "failed" && job.problem).toContain("Scheduled: Story Tube");
    expect(states()).toEqual(["Story Tube waiting"]);
  });

  it("refuses Instagram when the video has no public address", async () => {
    fake.uploadBase = "http://localhost:4007/uploads";
    const job = await publish(approval("ig", "yt"));

    expect(job.state === "failed" && job.problem).toContain("public https");
    expect(states()).toEqual(["Story Tube waiting"]);
  });

  it("sends nothing when the video changed after the user saw it", async () => {
    videoKey = "key-2";

    expect(await publish(approval("yt"))).toMatchObject({ state: "failed" });
    expect(fake.uploads).toBe(0);
    expect(fake.requests).toHaveLength(0);
  });

  it("asks for the video of the language that is being scheduled", async () => {
    expect(await publish({ ...approval("yt"), language: "fa" })).toEqual({ state: "idle" });
    expect(askedLanguage).toBe("fa");
    expect(listPosts(db, episodeId, "fa")).toHaveLength(1);
    expect(listPosts(db, episodeId, "en")).toHaveLength(0);
  });

  it("takes a waiting post back", async () => {
    await publish(approval("yt"));
    await publisher.takeBack(episodeId, "yt", "en");

    expect(states()).toEqual([]);
    expect(fake.posts).toHaveLength(0);
  });

  it("does not take back a post that went out meanwhile", async () => {
    await publish(approval("yt"));
    Object.assign(fake.posts[0] ?? {}, { releaseURL: "https://youtu.be/1", state: "PUBLISHED" });

    await expect(publisher.takeBack(episodeId, "yt", "en")).rejects.toThrow("no longer waits");
    expect(states()).toEqual(["Story Tube posted"]);
    expect(fake.posts).toHaveLength(1);
  });

  it("frees the channel of a waiting post that was removed in Postiz", async () => {
    await publish(approval("yt"));
    fake.posts = [];
    await publisher.refresh(episodeId);

    expect(states()).toEqual(["Story Tube removed"]);
  });

  it("does not delete an episode whose post still waits", async () => {
    await publish(approval("yt"));

    const result = runCommand({ db }, "episodes.delete", { id: episodeId });

    expect(result).toMatchObject({ ok: false });
    expect(listPosts(db)).toHaveLength(1);
  });
});

describe("the approved cover", () => {
  it("is uploaded on its own and put in the thumbnail field", async () => {
    coverPath = path.join(folder, "cover.png");
    await writeFile(coverPath, "cover");

    await publish(approval("yt"));

    expect(fake.uploads).toBe(2);
    expect(prependCalls).toEqual([]);
    expect(fake.requests[0]).toMatchObject({
      posts: [
        {
          value: [
            {
              image: [
                {
                  path: expect.stringMatching(/\.mp4$/) as unknown,
                  thumbnail: expect.stringMatching(/\.png$/) as unknown,
                },
              ],
            },
          ],
        },
      ],
    });
  });

  it("falls back to a short first frame when Postiz refuses to upload the cover alone", async () => {
    coverPath = path.join(folder, "cover.png");
    await writeFile(coverPath, "cover");
    fake.refusesPictures = true;

    await publish(approval("yt"));

    expect(prependCalls).toEqual([{ cover: coverPath, video: videoFile }]);
    // The refused cover upload did not count; only the merged video did.
    expect(fake.uploads).toBe(1);
    expect(fake.requests[0]).toMatchObject({
      posts: [
        {
          value: [
            {
              image: [
                { path: expect.stringMatching(/\.mp4$/) as unknown, thumbnailTimestamp: 1500 },
              ],
            },
          ],
        },
      ],
    });
  });

  it("keeps today's cover frame slider without an approved cover", async () => {
    await publish(approval("yt"));

    expect(fake.requests[0]).toMatchObject({
      posts: [{ value: [{ image: [{ thumbnailTimestamp: 1500 }] }] }],
    });
    expect(fake.requests[0]).not.toHaveProperty("posts.0.value.0.image.0.thumbnail");
  });
});

describe("changing the connection", () => {
  it("refuses a Postiz without the channels of waiting posts, until they are released", async () => {
    await publish(approval("yt"));

    expect(() => {
      mustShowPendingChannels(db, ["ig"]);
    }).toThrow("still waits");
    releasePendingPosts(db);
    mustShowPendingChannels(db, []);
    expect(states()).toEqual(["Story Tube removed"]);
  });
});
