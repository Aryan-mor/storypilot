import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pause, PAUSE_MS } from "./dom";

describe("pause", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it.each([
    [0, PAUSE_MS.min],
    [0.999_999, PAUSE_MS.max],
  ])("lasts between the shortest and the longest time (random %f)", async (random, ms) => {
    vi.spyOn(Math, "random").mockReturnValue(random);
    const done = vi.fn();
    void pause(new AbortController().signal).then(done);
    await vi.advanceTimersByTimeAsync(ms - 2);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2);
    expect(done).toHaveBeenCalled();
  });

  it("throws when the user stopped during it, so that nothing is pressed", async () => {
    const stopping = new AbortController();
    const result = expect(pause(stopping.signal)).rejects.toThrow();
    stopping.abort();
    await vi.advanceTimersByTimeAsync(PAUSE_MS.max);
    await result;
  });
});
