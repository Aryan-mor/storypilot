import { describe, expect, it, vi } from "vitest";
import type { PictureFile } from "@packages/pictures/picture-file";
import { ServiceWarning } from "../run-abortable";
import { createPictureMaker } from "./picture-maker";
import type { PictureTask } from "./picture-source";
import { createRequestSource } from "./request-source";

const TASK: PictureTask = {
  references: [],
  request: { prompt: "A red boat", shape: "9:16", size: "2k" },
};
const PICTURE: PictureFile = { bytes: Uint8Array.from([1, 2, 3]), mediaType: "image/png" };

const createHooks = () => ({ onFailed: vi.fn(), onFile: vi.fn(), onStep: vi.fn() });

/** Lets every waiting promise run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe("request source", () => {
  it("delivers the file, never inside start", async () => {
    const hooks = createHooks();
    const started = createRequestSource(() => Promise.resolve(PICTURE)).start(TASK, hooks);
    expect(started).toMatchObject({ ok: true, step: "making" });
    expect(hooks.onFile).not.toHaveBeenCalled();
    await settle();
    expect(hooks.onFile).toHaveBeenCalledExactlyOnceWith(PICTURE);
  });

  it("reports an error that is thrown at once, but only after start", async () => {
    const hooks = createHooks();
    createRequestSource(() => {
      throw new Error("No key");
    }).start(TASK, hooks);
    expect(hooks.onFailed).not.toHaveBeenCalled();
    await settle();
    expect(hooks.onFailed).toHaveBeenCalledExactlyOnceWith("No key", false);
  });

  it("passes on the steps of the work and marks a warning", async () => {
    const hooks = createHooks();
    createRequestSource(async (_task, _signal, onStep) => {
      await Promise.resolve();
      onStep("preparing");
      throw new ServiceWarning("Unusual activity");
    }).start(TASK, hooks);
    await settle();
    expect(hooks.onStep).toHaveBeenCalledExactlyOnceWith("preparing");
    expect(hooks.onFailed).toHaveBeenCalledExactlyOnceWith("Unusual activity", true);
  });

  it("aborts on stop and ignores what comes after", async () => {
    const hooks = createHooks();
    const signals: AbortSignal[] = [];
    const sources = [Promise.resolve(PICTURE), Promise.reject(new Error("Aborted"))].map((result) =>
      createRequestSource((_task, signal) => {
        signals.push(signal);
        return result;
      }),
    );
    for (const source of sources) {
      const started = source.start(TASK, hooks);
      if (started.ok) {
        started.stop();
      }
    }
    await settle();
    expect(signals.map(({ aborted }) => aborted)).toEqual([true, true]);
    expect(hooks.onFile).not.toHaveBeenCalled();
    expect(hooks.onFailed).not.toHaveBeenCalled();
  });

  it("is also held to one picture at a time by the maker", () => {
    const source = createRequestSource(() => new Promise<PictureFile>(() => undefined));
    const maker = createPictureMaker({
      folder: "unused",
      onChange: () => undefined,
      source: () => source,
    });
    expect(maker.start(TASK)).toEqual({ ok: true });
    expect(maker.start(TASK)).toMatchObject({ ok: false });
  });
});
