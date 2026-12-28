import { describe, expect, it, vi } from "vitest";
import { createSiteUnlock } from "./unlock-site";

const failed = (isWarning: boolean) =>
  ({ episodeId: null, isWarning, problem: "No", state: "failed" }) as const;

const work = (isWarning: boolean) => ({
  chat: { clear: vi.fn(), state: () => failed(isWarning) },
  pictures: {
    clear: vi.fn(),
    state: () => ({ isWarning, problem: "No", state: "failed" }) as const,
  },
  queue: {
    clear: vi.fn(),
    state: () => ({ episodeId: null, isWarning, problem: "No", state: "paused" }) as const,
  },
  warnings: { unlock: vi.fn() },
});

describe("site unlock", () => {
  it("also lifts the warning that the own work of the app keeps", () => {
    const own = work(true);
    const unlock = createSiteUnlock(own);
    unlock("flow");
    expect(own.queue.clear).toHaveBeenCalled();
    expect(own.pictures.clear).toHaveBeenCalled();
    expect(own.chat.clear).not.toHaveBeenCalled();
    unlock("gemini");
    expect(own.chat.clear).toHaveBeenCalled();
    expect(own.warnings.unlock.mock.calls).toEqual([["flow"], ["gemini"]]);
  });

  it("leaves other failures on screen", () => {
    const own = work(false);
    const unlock = createSiteUnlock(own);
    unlock("flow");
    unlock("gemini");
    expect(own.queue.clear).not.toHaveBeenCalled();
    expect(own.pictures.clear).not.toHaveBeenCalled();
    expect(own.chat.clear).not.toHaveBeenCalled();
    expect(own.warnings.unlock).toHaveBeenCalledTimes(2);
  });
});
