import { afterEach, describe, expect, it, vi } from "vitest";
import type { TabgateSituation } from "../../shared/tabgate";
import { createWarningWatch } from "./warning-watch";

const watches: { close: () => void }[] = [];

afterEach(() => {
  watches.splice(0).forEach((watch) => {
    watch.close();
  });
});

const setUp = (situation: TabgateSituation, isWarned = true) => {
  const read = vi.fn(() => Promise.resolve({ ...situation, hasConnection: true }));
  const warningGone = vi.fn();
  const watch = createWarningWatch({
    everyMs: 60_000,
    read,
    sites: [{ isWarned: () => isWarned, site: "flow", warningGone }],
  });
  watches.push(watch);
  return { read, warningGone, watch };
};

const flow = { message: "Unusual activity", site: "flow" } as const;
const gemini = { message: "Limit reached", site: "gemini" } as const;

describe("the watch for a lifted warning", () => {
  it.each<TabgateSituation>([
    { state: "ready" },
    { state: "chromeOffline" },
    { state: "warning", warnings: [gemini] },
  ])("lets the work continue when tabgate no longer holds it: %o", async (situation) => {
    const { warningGone, watch } = setUp(situation);
    await watch.look();
    expect(warningGone).toHaveBeenCalledOnce();
  });

  it.each<TabgateSituation>([
    { state: "warning", warnings: [flow] },
    { state: "notRunning" },
    { state: "removed" },
    { state: "otherProgram" },
    { problem: "", state: "notConnected" },
  ])("keeps waiting while tabgate holds it or cannot say: %o", async (situation) => {
    const { warningGone, watch } = setUp(situation);
    await watch.look();
    expect(warningGone).not.toHaveBeenCalled();
  });

  it("asks nothing while no work waits", async () => {
    const { read, watch } = setUp({ state: "ready" }, false);
    await watch.look();
    expect(read).not.toHaveBeenCalled();
  });
});
