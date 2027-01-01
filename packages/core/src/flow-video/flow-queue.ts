import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import {
  flowTakeIdSchema,
  type FlowSceneId,
  type FlowTakeId,
} from "@packages/db/flow-scenes/flow-ids";
import {
  chooseFlowTake,
  deleteFlowTake,
  findFlowScene,
  findFlowTake,
  insertFlowTake,
  listActiveFlowTakes,
  listFlowScenes,
  listFlowTakes,
  updateFlowTake,
} from "@packages/db/flow-scenes/query";
import type { FlowScene, FlowTake } from "@packages/db/flow-scenes/table";
import { probeClip } from "@packages/render/probe";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { readPicture } from "../pictures/picture-files";
import { toProblem, type Problem } from "../problem";
import { storyPictureProject } from "../stories/picture-project";
import { checkOwnClip, flowClipPath, keepClip } from "./clip-files";
import type { FlowOrder, FlowOutcome, FlowSource } from "./flow-source";
import {
  isActiveTake,
  isOfScene,
  readFlowScenes,
  saveFlowScenes,
  type FlowSceneInput,
  type FlowSceneView,
} from "./scenes";

const RETRY_MS = 5000;

const LOOK_IN_FLOW =
  "Flow may have made this video and taken credits. Look in Flow: download it there and attach it here, or make it again.";
const HAS_CLIP = "It has a video. Ask to make it again to pay for a new one.";
const IN_LINE = "It is in the queue already.";

/** Errors that are about this one scene. Any other one can cost the next scene its credits too. */
const FAILS_SCENE: ReadonlySet<string> = new Set([
  "flow_failed",
  "flow_minors_refusal",
  "flow_policy",
  "invalid_request",
  "request_id_used",
]);

export interface FlowQueueState {
  /** Why it waits, or why it tries again. */
  problem: string | null;
  state: "idle" | "paused" | "running";
}

export interface FlowMakeRequest {
  /** The user allowed to pay for these clips. */
  allowCredits: true;
  episodeId: EpisodeId;
  /** Also make what has a clip already, and what may have been paid for. */
  remake?: boolean | undefined;
  /** Left out, all scenes of the episode. */
  sceneIds?: readonly FlowSceneId[] | undefined;
}

export interface FlowMakeResult {
  ok: true;
  /** Numbers of the scenes. */
  queued: number[];
  skipped: { number: number; reason: string }[];
}

export interface FlowStopResult {
  /** True when Flow already got one, which is still collected. */
  stillMaking: boolean;
}

export interface FlowVideoState {
  queue: FlowQueueState;
  scenes: (FlowSceneView & { videoFile: string | null })[];
}

/** The scenes of episodes and the queue that makes their clips. */
export interface FlowQueue {
  /** Uses the user's own file as the clip of a scene. */
  attach: (sceneId: FlowSceneId, file: string) => Promise<void>;
  /** Ends the following without cancelling anything. Nothing is saved after it. */
  close: () => void;
  make: (request: FlowMakeRequest) => Problem | FlowMakeResult;
  read: (episodeId: EpisodeId) => FlowVideoState;
  /** Goes on after a restart of the app. What a failure stopped waits for `make`. */
  resume: () => void;
  /** Saves the scenes of an episode, in order. */
  save: (episodeId: EpisodeId, scenes: readonly FlowSceneInput[]) => Promise<FlowVideoState>;
  /** Removes what waits. What Flow did not get yet is cancelled. */
  stop: () => Promise<FlowStopResult>;
}

interface FlowQueueOptions {
  /** The folder of the clips. */
  clips: string;
  db: Database;
  onChange: () => void;
  /** The folder of the pictures, which holds the frames. */
  pictures: string;
  probe?: typeof probeClip;
  retryMs?: number;
  source: FlowSource;
}

interface Job {
  isStopping: boolean;
  /** True between two tries to reach the source. */
  isWaiting: boolean;
  readonly takeId: FlowTakeId;
  readonly wait: AbortController;
}

const skipReason = (
  scene: FlowScene,
  takes: readonly FlowTake[],
  isRemake: boolean,
): string | undefined => {
  const latest = takes.at(-1);
  if (latest && isActiveTake(latest)) {
    return IN_LINE;
  }
  if (isRemake) {
    return undefined;
  }
  const clip = takes.find(({ id }) => id === scene.takeId);
  if (clip && (clip.source === "attached" || isOfScene(clip, scene))) {
    return HAS_CLIP;
  }
  const isPaidMaybe = latest?.state === "failed" && latest.isSent && isOfScene(latest, scene);
  return isPaidMaybe ? LOOK_IN_FLOW : undefined;
};

const newTake = (
  scene: FlowScene,
  source: FlowTake["source"],
  state: FlowTake["state"],
): FlowTake => ({
  appId: null,
  createdAt: new Date(),
  endFrame: scene.endFrame,
  id: flowTakeIdSchema.parse(randomUUID()),
  isSent: false,
  problem: null,
  prompt: scene.prompt,
  requestId: randomUUID(),
  sceneId: scene.id,
  source,
  startFrame: scene.startFrame,
  state,
});

/**
 * Makes the clips of scenes one after another. The queue is the saved takes, so it goes on after a
 * restart. A request that may have gone out is taken up again, never sent a second time.
 */
export const createFlowQueue = ({
  clips,
  db,
  onChange,
  pictures,
  probe = probeClip,
  retryMs = RETRY_MS,
  source,
}: FlowQueueOptions): FlowQueue => {
  const closed = new AbortController();
  // A function, because it can turn true during any wait.
  const isClosed = (): boolean => closed.signal.aborted;
  let isDraining = false;
  let problem: string | null = null;
  let current: Job | undefined;

  const show = (next: string | null): void => {
    problem = next;
    onChange();
  };

  const fail = (take: FlowTake, reason: string, isSent: boolean): void => {
    updateFlowTake(db, take.id, { isSent, problem: reason, state: "failed" });
    onChange();
  };

  const readOrder = async (take: FlowTake, appId: string): Promise<FlowOrder> => {
    const scene = findFlowScene(db, take.sceneId);
    if (!scene) {
      throw new Error("This scene no longer exists");
    }
    const { storyId } = mustFindEpisode(db, scene.episodeId);
    return {
      endFrame: take.endFrame ? await readPicture(pictures, take.endFrame) : undefined,
      mayPost: !take.isSent && (take.appId === null || take.appId === appId),
      project: storyPictureProject(db, storyId),
      prompt: take.prompt,
      requestId: take.requestId,
      startFrame: await readPicture(pictures, take.startFrame),
    };
  };

  /** Keeps the queue waiting, also after a restart, until the user asks to make something. */
  const hold = (reason: string): void => {
    const next = listActiveFlowTakes(db).find(({ state }) => state === "queued");
    if (next) {
      updateFlowTake(db, next.id, { problem: `The queue stopped: ${reason}` });
    }
    show(reason);
  };

  /** False when the queue has to wait for the user. */
  const settle = async (take: FlowTake, job: Job, outcome: FlowOutcome): Promise<boolean> => {
    if (outcome.state === "done") {
      await keepClip(clips, take.id, outcome.file, probe);
      if (isClosed()) {
        return false;
      }
      updateFlowTake(db, take.id, { isSent: true, problem: null, state: "done" });
      chooseFlowTake(db, take.sceneId, take.id);
      onChange();
      return true;
    }
    if (outcome.state === "unknown") {
      fail(take, LOOK_IN_FLOW, true);
      hold(LOOK_IN_FLOW);
      return false;
    }
    const isSent = outcome.isSent || (findFlowTake(db, take.id)?.isSent ?? false);
    if (job.isStopping && !isSent) {
      deleteFlowTake(db, take.id);
      onChange();
      return true;
    }
    const isSceneProblem = FAILS_SCENE.has(outcome.code);
    if (isSent || isSceneProblem) {
      fail(take, outcome.problem, isSent);
      if (!isSceneProblem) {
        hold(outcome.problem);
      }
      return isSceneProblem;
    }
    // Certainly not sent: it waits under a new id, which tabgate takes as a new request.
    updateFlowTake(db, take.id, {
      appId: null,
      problem: outcome.problem,
      requestId: randomUUID(),
      state: "queued",
    });
    show(outcome.problem);
    return false;
  };

  const waitAndRetry = async (job: Job, reason: string): Promise<void> => {
    job.isWaiting = true;
    show(reason);
    const signal = AbortSignal.any([closed.signal, job.wait.signal]);
    await sleep(retryMs, undefined, { signal }).catch(() => undefined);
    job.isWaiting = false;
  };

  /** False when the queue has to wait for the user. */
  const work = async (take: FlowTake, job: Job): Promise<boolean> => {
    let appId: string;
    try {
      appId = await source.check();
    } catch (error) {
      if (isClosed()) {
        return false;
      }
      if (take.state === "queued") {
        show(toProblem(error).problem);
        return false;
      }
      await waitAndRetry(job, toProblem(error).problem);
      return true;
    }
    // A stop can have removed it while the source was asked.
    if (isClosed() || !findFlowTake(db, take.id)) {
      return !isClosed();
    }
    let order: FlowOrder;
    try {
      order = await readOrder(take, appId);
    } catch (error) {
      if (!isClosed()) {
        fail(take, toProblem(error).problem, take.isSent);
      }
      return !isClosed();
    }
    if (isClosed()) {
      return false;
    }
    if (take.state === "queued") {
      // Saved before it leaves, so that a crash cannot send it twice.
      updateFlowTake(db, take.id, { appId, problem: null, state: "sending" });
      show(null);
    }
    try {
      const outcome = await source.run(order, {
        onSent: () => {
          if (!isClosed()) {
            updateFlowTake(db, take.id, { isSent: true });
            show(null);
          }
        },
        shouldStop: () => job.isStopping,
        signal: closed.signal,
      });
      return isClosed() ? false : await settle(take, job, outcome);
    } catch (error) {
      if (isClosed()) {
        return false;
      }
      await waitAndRetry(job, toProblem(error).problem);
      return true;
    }
  };

  const drain = async (): Promise<void> => {
    for (;;) {
      const [take] = isClosed() ? [] : listActiveFlowTakes(db);
      if (!take) {
        return;
      }
      if (take.state === "queued" && take.problem !== null) {
        problem = take.problem;
        return;
      }
      current = {
        isStopping: false,
        isWaiting: false,
        takeId: take.id,
        wait: new AbortController(),
      };
      // A retry of the same take keeps what was asked about it.
      let isGoingOn = true;
      const job = current;
      while (isGoingOn) {
        const now = isClosed() ? undefined : findFlowTake(db, take.id);
        if (!now || !isActiveTake(now)) {
          break;
        }
        isGoingOn = await work(now, job);
      }
      current = undefined;
      if (!isGoingOn) {
        return;
      }
    }
  };

  const resume = (): void => {
    if (isDraining || isClosed()) {
      return;
    }
    isDraining = true;
    problem = null;
    void drain()
      .catch((error: unknown) => {
        problem = toProblem(error).problem;
      })
      .finally(() => {
        isDraining = false;
        current = undefined;
        if (!isClosed()) {
          onChange();
        }
      });
  };

  const add = ({ episodeId, remake = false, sceneIds }: FlowMakeRequest): FlowMakeResult => {
    mustFindEpisode(db, episodeId);
    const scenes = listFlowScenes(db, episodeId);
    const unknown = sceneIds?.find((id) => !scenes.some((scene) => scene.id === id));
    if (scenes.length === 0 || unknown) {
      throw new Error("This episode has no such scene. Set its scenes first");
    }
    const takes = listFlowTakes(db, episodeId);
    const result: FlowMakeResult = { ok: true, queued: [], skipped: [] };
    for (const [index, scene] of scenes.entries()) {
      if (sceneIds && !sceneIds.includes(scene.id)) {
        continue;
      }
      const own = takes.filter(({ sceneId }) => sceneId === scene.id);
      const reason = skipReason(scene, own, remake);
      if (reason) {
        result.skipped.push({ number: index + 1, reason });
        continue;
      }
      insertFlowTake(db, newTake(scene, "flow", "queued"));
      result.queued.push(index + 1);
    }
    return result;
  };

  const state = (): FlowQueueState => {
    if (isDraining) {
      return { problem, state: "running" };
    }
    return listActiveFlowTakes(db).length > 0
      ? { problem, state: "paused" }
      : { problem: null, state: "idle" };
  };

  const read = (episodeId: EpisodeId): FlowVideoState => {
    mustFindEpisode(db, episodeId);
    const scenes = readFlowScenes(db, episodeId).map((scene) => ({
      ...scene,
      videoFile: scene.clipId ? flowClipPath(clips, scene.clipId) : null,
    }));
    return { queue: state(), scenes };
  };

  return {
    attach: async (sceneId, file) => {
      const mustBeFree = (): FlowScene => {
        const scene = findFlowScene(db, sceneId);
        if (!scene) {
          throw new Error("This scene no longer exists");
        }
        const takes = listFlowTakes(db, scene.episodeId).filter((take) => take.sceneId === sceneId);
        if (takes.some(isActiveTake)) {
          throw new Error("This scene is being made. Stop it first");
        }
        return scene;
      };
      mustBeFree();
      await checkOwnClip(file);
      const take = newTake(mustBeFree(), "attached", "done");
      await keepClip(clips, take.id, file, probe);
      mustBeFree();
      insertFlowTake(db, take);
      chooseFlowTake(db, sceneId, take.id);
      onChange();
    },
    close: () => {
      closed.abort();
    },
    make: (request) => {
      try {
        const result = add(request);
        // The user asked, so what stopped the queue is tried again.
        for (const take of listActiveFlowTakes(db).filter(({ state }) => state === "queued")) {
          updateFlowTake(db, take.id, { problem: null });
        }
        resume();
        onChange();
        return result;
      } catch (error) {
        return toProblem(error);
      }
    },
    read,
    resume,
    save: async (episodeId, scenes) => {
      await saveFlowScenes(db, pictures, episodeId, scenes);
      onChange();
      return read(episodeId);
    },
    stop: async () => {
      for (const take of listActiveFlowTakes(db)) {
        if (take.state === "queued" && take.id !== current?.takeId) {
          deleteFlowTake(db, take.id);
        }
      }
      const job = current;
      const take = job && findFlowTake(db, job.takeId);
      let stillMaking = false;
      if (job && take && isActiveTake(take)) {
        job.isStopping = true;
        if (take.state === "queued") {
          deleteFlowTake(db, take.id);
        } else if (job.isWaiting) {
          // It cannot be asked about, so it is left to the user.
          fail(take, LOOK_IN_FLOW, true);
          job.wait.abort();
        } else if (take.isSent) {
          stillMaking = true;
        } else {
          await source.cancel(take.requestId).catch(() => undefined);
        }
      }
      problem = null;
      onChange();
      return { stillMaking };
    },
  };
};
