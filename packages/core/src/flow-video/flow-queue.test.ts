import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { listActiveFlowTakes, listFlowTakes } from "@packages/db/flow-scenes/query";
import { createTestEpisode, testShot, type TestEpisode } from "../takes/test-episode";
import { createFlowQueue, type FlowQueue } from "./flow-queue";
import type { FlowHooks, FlowOrder, FlowOutcome, FlowSource } from "./flow-source";
import { saveFlowScenes } from "./scenes";

const FRAME = { bytes: new Uint8Array([1, 2, 3]), mediaType: "image/png" as const };
const probe = () => Promise.resolve({ hasAudio: true, seconds: 8 });

type Answer = (order: FlowOrder, hooks: FlowHooks) => Promise<FlowOutcome>;

let test: TestEpisode;
let folder: string;
let answers: Answer[];
let orders: FlowOrder[];
let cancelled: string[];
let checkProblem: string | undefined;
let queues: FlowQueue[];

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "flow-"));
  await writeFile(path.join(folder, "made.mp4"), "video");
  test = createTestEpisode();
  test.save(testShot("A door", [test.ida], test.ida), testShot("A hall", [test.tom], test.tom));
  answers = [];
  orders = [];
  cancelled = [];
  checkProblem = undefined;
  queues = [];
  const [first, second] = test.shots();
  await saveFlowScenes(test.db, folder, test.episode.id, [
    { prompt: "She opens the door", shotIds: first ? [first.id] : [], startFrame: FRAME },
    { prompt: "He looks up", shotIds: second ? [second.id] : [], startFrame: FRAME },
  ]);
});

afterEach(async () => {
  for (const queue of queues) {
    queue.close();
  }
  test.db.$client.close();
  await rm(folder, { force: true, recursive: true });
});

const done: Answer = (_order, { onSent }) => {
  onSent();
  return Promise.resolve({ file: path.join(folder, "made.mp4"), state: "done" });
};

const refused =
  (code: string, isSent: boolean): Answer =>
  () =>
    Promise.resolve({ code, isSent, problem: `Flow says: ${code}`, state: "failed" });

const source: FlowSource = {
  cancel: (requestId) => {
    cancelled.push(requestId);
    return Promise.resolve();
  },
  check: () => (checkProblem ? Promise.reject(new Error(checkProblem)) : Promise.resolve("app-1")),
  run: (order, hooks) => {
    orders.push(order);
    return (answers.shift() ?? done)(order, hooks);
  },
};

const openQueue = (): FlowQueue => {
  const queue = createFlowQueue({
    clips: path.join(folder, "clips"),
    db: test.db,
    onChange: () => undefined,
    pictures: folder,
    probe,
    retryMs: 5,
    source,
  });
  queues.push(queue);
  return queue;
};

const make = (queue: FlowQueue, remake = false) =>
  queue.make({ allowCredits: true, episodeId: test.episode.id, remake });

const readState = (queue: FlowQueue) => queue.read(test.episode.id).queue;

const settled = async (queue: FlowQueue): Promise<void> => {
  while (readState(queue).state === "running") {
    await sleep(5);
  }
};

const scenes = () => openQueue().read(test.episode.id).scenes;

const hang: Answer = (_order, { signal }) =>
  new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => {
      reject(new Error("closed"));
    });
  });

describe("createFlowQueue", () => {
  it("makes the scenes one after another and keeps the clips", async () => {
    const queue = openQueue();

    expect(make(queue)).toMatchObject({ queued: [1, 2] });
    await settled(queue);

    expect(scenes().map(({ status }) => status)).toEqual(["done", "done"]);
    const [take] = listFlowTakes(test.db, test.episode.id);
    await expect(stat(path.join(folder, "clips", `${take?.id ?? ""}.mp4`))).resolves.toBeDefined();
  });

  it("does not pay twice for a scene that has a video, unless asked", async () => {
    const queue = openQueue();
    make(queue);
    await settled(queue);

    expect(make(queue)).toMatchObject({ queued: [], skipped: [{ number: 1 }, { number: 2 }] });
    expect(make(queue, true)).toMatchObject({ queued: [1, 2] });
  });

  it("keeps the exact error of one scene and goes on with the next", async () => {
    answers = [refused("flow_policy", true)];
    const queue = openQueue();

    make(queue);
    await settled(queue);

    expect(scenes()).toMatchObject([
      { maybeSent: true, problem: "Flow says: flow_policy", status: "failed" },
      { status: "done" },
    ]);
    expect(make(queue)).toMatchObject({ queued: [] });
    expect(orders).toHaveLength(2);
  });

  it.each(["flow_quota", "flow_timeout", "page_failed"])(
    "pays for nothing more after %s took credits, also after a restart",
    async (code) => {
      answers = [refused(code, true)];
      const queue = openQueue();

      make(queue);
      await settled(queue);
      const restarted = openQueue();
      restarted.resume();
      await settled(restarted);

      expect(scenes()).toMatchObject([{ status: "failed" }, { status: "queued" }]);
      expect(readState(restarted)).toEqual({
        problem: `The queue stopped: Flow says: ${code}`,
        state: "paused",
      });
      expect(orders).toHaveLength(1);

      make(restarted);
      await settled(restarted);

      expect(scenes()).toMatchObject([{ status: "failed" }, { status: "done" }]);
      expect(orders).toHaveLength(2);
    },
  );

  it("waits with the whole queue when Flow is out of credits, and sends under a new id", async () => {
    answers = [refused("flow_quota", false)];
    const queue = openQueue();

    make(queue);
    await settled(queue);

    expect(readState(queue)).toEqual({ problem: "Flow says: flow_quota", state: "paused" });
    expect(orders).toHaveLength(1);
    const [waiting] = listActiveFlowTakes(test.db);
    expect(waiting?.state).toBe("queued");
    expect(waiting?.requestId).not.toBe(orders[0]?.requestId);

    make(queue);
    await settled(queue);
    expect(scenes().map(({ status }) => status)).toEqual(["done", "done"]);
  });

  it("goes on after a restart with the same id, and may still post what never left", async () => {
    answers = [hang];
    const first = openQueue();
    make(first);
    await sleep(20);
    first.close();

    const second = openQueue();
    second.resume();
    await settled(second);

    expect(orders[1]?.requestId).toBe(orders[0]?.requestId);
    expect(orders[1]?.mayPost).toBe(true);
    expect(cancelled).toEqual([]);
    expect(scenes().map(({ status }) => status)).toEqual(["done", "done"]);
  });

  it("never posts again what Flow got", async () => {
    answers = [
      (order, hooks) => {
        hooks.onSent();
        return hang(order, hooks);
      },
    ];
    const first = openQueue();
    make(first);
    await sleep(20);
    first.close();
    answers = [() => Promise.resolve({ state: "unknown" })];

    const second = openQueue();
    second.resume();
    await settled(second);

    expect(orders[1]?.mayPost).toBe(false);
    expect(scenes()[0]).toMatchObject({ maybeSent: true, status: "failed" });
  });

  it("does not take an outage for a failed video", async () => {
    answers = [() => Promise.reject(new Error("tabgate did not answer."))];
    const queue = openQueue();

    make(queue);
    await settled(queue);

    expect(orders[1]?.requestId).toBe(orders[0]?.requestId);
    expect(scenes()[0]?.status).toBe("done");
  });

  it("queues nothing away while tabgate is not there", async () => {
    checkProblem = "tabgate is not running.";
    const queue = openQueue();

    make(queue);
    await settled(queue);

    expect(readState(queue)).toEqual({ problem: "tabgate is not running.", state: "paused" });
    expect(orders).toHaveLength(0);
  });

  it("stops what waits, and cancels only what Flow did not get", async () => {
    answers = [hang];
    const queue = openQueue();
    make(queue);
    await sleep(20);

    await expect(queue.stop()).resolves.toEqual({ stillMaking: false });

    expect(cancelled).toEqual([orders[0]?.requestId]);
    expect(listFlowTakes(test.db, test.episode.id)).toHaveLength(1);
  });

  it("goes on collecting a video that Flow got", async () => {
    answers = [
      (order, hooks) => {
        hooks.onSent();
        return hang(order, hooks);
      },
    ];
    const queue = openQueue();
    make(queue);
    await sleep(20);

    await expect(queue.stop()).resolves.toEqual({ stillMaking: true });

    expect(cancelled).toEqual([]);
  });

  it("uses an attached file in place of a failed video", async () => {
    answers = [refused("flow_policy", true), refused("flow_policy", true)];
    const queue = openQueue();
    make(queue);
    await settled(queue);
    const [scene] = scenes();

    if (!scene) {
      throw new Error("no scene");
    }
    await queue.attach(scene.id, path.join(folder, "made.mp4"));

    expect(scenes()[0]).toMatchObject({
      clipId: expect.any(String) as string,
      source: "attached",
      status: "done",
    });
  });
});
