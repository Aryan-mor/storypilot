import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cancelTabgateVideo, runTabgateVideo, type TabgateVideoJob } from "./make-video";
import { STAND_IN_KEY, startStandIn, type StandIn } from "./stand-in";
import { fromWire } from "./wire";

const FRAME = { bytes: new Uint8Array([1, 2, 3]), mediaType: "image/png" as const };
const RESULT = { created: 1, credits: 10, data: [{ mediaType: "video/mp4", path: "C:/v.mp4" }] };

let standIn: StandIn;

beforeEach(async () => {
  standIn = await startStandIn();
});

afterEach(async () => {
  await standIn.close();
});

const connection = () => ({ address: standIn.address, key: STAND_IN_KEY });

const job = (change: Partial<TabgateVideoJob> = {}): TabgateVideoJob => ({
  mayPost: true,
  project: "storypilot-story-1",
  prompt: "She turns around",
  requestId: randomUUID(),
  startFrame: FRAME,
  ...change,
});

const run = (video: TabgateVideoJob, change: { shouldStop?: boolean } = {}) => {
  const seen = { sent: 0 };
  const outcome = runTabgateVideo(connection(), video, {
    onSent: () => {
      seen.sent += 1;
    },
    retryMs: 1,
    shouldStop: () => change.shouldStop ?? false,
    signal: new AbortController().signal,
  });
  return { outcome, seen };
};

const posts = () => standIn.calls.filter(({ path }) => path === "/v1/videos/generations");

describe("runTabgateVideo", () => {
  it("posts the frames with the allow flag and returns the file of tabgate", async () => {
    standIn.jobs.push({ result: RESULT, steps: ["preparing", "making"] });
    const video = job({ endFrame: FRAME });

    const { outcome, seen } = run(video);

    await expect(outcome).resolves.toEqual({ path: "C:/v.mp4", state: "done" });
    expect(seen.sent).toBe(1);
    const [post] = posts();
    expect(post?.headers["x-tabgate-request-id"]).toBe(video.requestId);
    expect(fromWire(JSON.parse(post?.body ?? "{}"))).toMatchObject({
      allowCredits: true,
      endImageUrl: "data:image/png;base64,AQID",
      imageUrl: "data:image/png;base64,AQID",
      model: "flow-video",
    });
  });

  it("gives the exact error of Flow and whether it was sent", async () => {
    const error = { code: "flow_policy", message: "This prompt might violate our policies." };
    standIn.jobs.push({ error, steps: ["making"] });

    await expect(run(job()).outcome).resolves.toEqual({
      code: "flow_policy",
      isSent: true,
      problem: error.message,
      state: "failed",
    });
  });

  it("takes up a running request without posting it again", async () => {
    standIn.jobs.push({ result: RESULT });
    const video = job();
    await run(video).outcome;

    await expect(run(video).outcome).resolves.toEqual({ path: "C:/v.mp4", state: "done" });
    expect(posts()).toHaveLength(1);
  });

  it("reads what tabgate wrote down after a restart", async () => {
    const video = job();
    standIn.videos.set(video.requestId, { path: "C:/kept.mp4", status: "done" });

    await expect(run(video).outcome).resolves.toEqual({ path: "C:/kept.mp4", state: "done" });
    expect(posts()).toHaveLength(0);
  });

  it("does not post what may already have gone out", async () => {
    const lost = job();
    standIn.videos.set(lost.requestId, { status: "sent" });

    await expect(run(lost).outcome).resolves.toEqual({ state: "unknown" });
    await expect(run(job({ mayPost: false })).outcome).resolves.toEqual({ state: "unknown" });
    expect(posts()).toHaveLength(0);
  });

  it("posts once when the answer gets lost", async () => {
    standIn.lostPosts.push("lost");

    await expect(run(job()).outcome).rejects.toMatchObject({ code: "unreachable" });
    expect(posts()).toHaveLength(1);
  });

  it("posts nothing when it was stopped before", async () => {
    const { outcome } = run(job(), { shouldStop: true });

    await expect(outcome).resolves.toMatchObject({ code: "request_stopped", isSent: false });
    expect(posts()).toHaveLength(0);
  });

  it("does not cancel what Flow already got", async () => {
    standIn.jobs.push({ isEndless: true, steps: ["making"] });
    const video = job();
    const stop = new AbortController();
    const outcome = runTabgateVideo(connection(), video, {
      onSent: () => {
        void cancelTabgateVideo(connection(), video.requestId).then(() => {
          stop.abort();
        });
      },
      retryMs: 1,
      shouldStop: () => false,
      signal: stop.signal,
    });

    await expect(outcome).rejects.toThrow();
    expect(standIn.calls.filter(({ path }) => path.endsWith("/cancel"))).toHaveLength(0);
  });
});
