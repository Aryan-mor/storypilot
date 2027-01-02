import { EventEmitter } from "node:events";
import type { Worker } from "node:worker_threads";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { faceRequestSchema } from "./face-messages";
import { createWorkerDetector } from "./worker-detector";

const pixels = { data: new Uint8Array(3), height: 1, width: 1 };

class FakeWorker extends EventEmitter {
  readonly asked: number[] = [];
  terminate = vi.fn(() => Promise.resolve(0));
  unref = vi.fn();

  postMessage(message: unknown): void {
    this.asked.push(faceRequestSchema.parse(message).id);
  }
}

const detector = () => {
  const workers: FakeWorker[] = [];
  const detect = createWorkerDetector(() => {
    const worker = new FakeWorker();
    workers.push(worker);
    return worker as unknown as Worker;
  });
  return { detect, workers };
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createWorkerDetector", () => {
  it("starts one worker and gives each answer to who asked", async () => {
    const { detect, workers } = detector();
    const first = detect(pixels);
    const second = detect(pixels);
    const [worker] = workers;

    worker?.emit("message", { error: "broken", id: 2 });
    worker?.emit("message", { faces: [], id: 1 });

    await expect(first).resolves.toEqual([]);
    await expect(second).rejects.toThrow("broken");
    expect(workers).toHaveLength(1);
  });

  it("ends an idle worker and starts another for the next picture", async () => {
    const { detect, workers } = detector();
    const first = detect(pixels);
    workers[0]?.emit("message", { faces: [], id: 1 });
    await first;

    await vi.advanceTimersByTimeAsync(60_000);
    expect(workers[0]?.terminate).toHaveBeenCalledOnce();
    void detect(pixels);
    expect(workers).toHaveLength(2);
  });

  it("fails what waits for a worker that stops", async () => {
    const { detect, workers } = detector();
    const first = detect(pixels);

    workers[0]?.emit("exit", 1);

    await expect(first).rejects.toThrow("stopped");
  });
});
