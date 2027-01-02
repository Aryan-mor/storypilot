import type { Worker } from "node:worker_threads";
import type { DetectFaces, FoundFace } from "@packages/faces/face";
import { faceReplySchema } from "./face-messages";

/** The models take memory, so the worker ends when no video has needed it for this long. */
const IDLE_MS = 60_000;

interface Waiting {
  reject: (cause: Error) => void;
  resolve: (faces: readonly FoundFace[]) => void;
}

/** Looks for faces in a worker thread, which is started when it is first needed. */
export const createWorkerDetector = (start: () => Worker): DetectFaces => {
  const waiting = new Map<number, Waiting>();
  let worker: undefined | Worker;
  let idle: NodeJS.Timeout | undefined;
  let lastId = 0;

  const drop = (gone: Worker, cause: Error): void => {
    if (worker !== gone) {
      return;
    }
    worker = undefined;
    for (const { reject } of waiting.values()) {
      reject(cause);
    }
    waiting.clear();
  };

  const rest = (): void => {
    const resting = worker;
    if (waiting.size > 0 || !resting) {
      return;
    }
    idle = setTimeout(() => {
      worker = undefined;
      void resting.terminate();
    }, IDLE_MS);
    idle.unref();
  };

  const answer = (message: unknown): void => {
    const reply = faceReplySchema.parse(message);
    const request = waiting.get(reply.id);
    waiting.delete(reply.id);
    if ("error" in reply) {
      request?.reject(new Error(`Looking for faces failed: ${reply.error}`));
    } else {
      request?.resolve(reply.faces);
    }
    rest();
  };

  const running = (): Worker => {
    if (worker) {
      return worker;
    }
    const started = start();
    started.unref();
    started.on("message", answer);
    started.on("error", (cause) => {
      drop(started, new Error("Looking for faces failed", { cause }));
    });
    started.on("exit", () => {
      drop(started, new Error("Looking for faces stopped"));
    });
    worker = started;
    return started;
  };

  return (pixels) =>
    new Promise((resolve, reject) => {
      clearTimeout(idle);
      lastId += 1;
      waiting.set(lastId, { reject, resolve });
      running().postMessage({ id: lastId, pixels });
    });
};
