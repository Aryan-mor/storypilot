import { describe, expect, it, vi } from "vitest";
import { cancelOnQuit } from "./cancel-on-quit";
import { createTabgateJobs } from "./tabgate-jobs";

const setUp = () => {
  const quit = new AbortController();
  const jobs = createTabgateJobs(quit.signal);
  let listener: (event: { preventDefault: () => void }) => void = () => undefined;
  const app = {
    on: (_event: "before-quit", added: typeof listener) => {
      listener = added;
    },
    quit: vi.fn(),
  };
  const stopWork = vi.fn();
  cancelOnQuit({ app, jobs, quit, stopWork });
  const beforeQuit = () => {
    const preventDefault = vi.fn();
    listener({ preventDefault });
    return preventDefault;
  };
  return { app, beforeQuit, jobs, stopWork };
};

describe("quitting", () => {
  it("is not held back while nothing runs in tabgate", () => {
    const { beforeQuit, stopWork } = setUp();
    expect(beforeQuit()).not.toHaveBeenCalled();
    expect(stopWork).not.toHaveBeenCalled();
  });

  it("stops the running jobs first, and then goes on", async () => {
    const { app, beforeQuit, jobs, stopWork } = setUp();
    void jobs.run(
      new AbortController().signal,
      (signal) =>
        new Promise((resolve) => {
          signal.addEventListener("abort", resolve);
        }),
    );
    expect(beforeQuit()).toHaveBeenCalledOnce();
    expect(stopWork).toHaveBeenCalledOnce();
    await vi.waitFor(() => {
      expect(app.quit).toHaveBeenCalledOnce();
    });
    expect(beforeQuit()).not.toHaveBeenCalled();
  });
});
