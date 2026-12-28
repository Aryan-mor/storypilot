import { describe, expect, it, vi } from "vitest";
import type { JobOrder, JobReport } from "@packages/protocol/jobs";
import { startGeminiJob } from "../gemini/gemini-job";
import { createWarningLock } from "../warnings/warning-lock";
import { createChromeJobs, MAX_WAITING_API_JOBS, type JobDoor } from "./chrome-jobs";

const connect = () => {
  const warnings = createWarningLock();
  const chrome = createChromeJobs(() => [], warnings);
  const orders: JobOrder[] = [];
  const peer = chrome.onConnected((order) => {
    orders.push(order);
  });
  return { chrome, orders, peer, warnings };
};

const gemini = (door: JobDoor, prompt: string) => {
  const hooks = {
    onAnswer: vi.fn(),
    onFailed: vi.fn(),
    onOpened: vi.fn(),
    onStep: vi.fn(),
  };
  return { hooks, started: startGeminiJob(door, { chat: undefined, prompt }, hooks) };
};

const promptsOf = (orders: readonly JobOrder[]): string[] =>
  orders.flatMap((order) => (order.type === "chatStart" ? [order.prompt] : []));

const lastId = (orders: readonly JobOrder[]): string =>
  orders.findLast((order) => order.type === "chatStart")?.id ?? "";

const answer = (id: string): JobReport => ({
  id,
  isLast: true,
  text: "done",
  type: "chatAnswerPart",
});

const warn = (id: string): JobReport => ({
  id,
  isWarning: true,
  problem: "Limit reached",
  type: "chatFailed",
});

/** The next job starts after what the ended one does at once. */
const nextTurn = (): Promise<void> => Promise.resolve();

describe("the line", () => {
  it("lets the app wait for a request of a program, and go before the others", async () => {
    const { chrome, orders, peer } = connect();
    gemini(chrome.api, "api 1");
    gemini(chrome.api, "api 2");
    const app = gemini(chrome, "app");
    expect(app.started).toMatchObject({ ok: true, step: "inLine" });
    expect(promptsOf(orders)).toEqual(["api 1"]);
    peer.receive(answer(lastId(orders)));
    await nextTurn();
    expect(promptsOf(orders)).toEqual(["api 1", "app"]);
    expect(app.hooks.onStep).toHaveBeenCalledWith("opening");
    peer.receive(answer(lastId(orders)));
    await nextTurn();
    expect(promptsOf(orders)).toEqual(["api 1", "app", "api 2"]);
  });

  it("refuses a second job of the app, running or waiting", () => {
    const { chrome } = connect();
    gemini(chrome, "app");
    expect(gemini(chrome, "again").started).toMatchObject({ ok: false });
    const other = connect().chrome;
    gemini(other.api, "api");
    gemini(other, "app");
    expect(gemini(other, "again").started).toMatchObject({ ok: false });
  });

  it("lets what the app does next go before a waiting request", async () => {
    const { chrome, orders, peer } = connect();
    const first = gemini(chrome, "write");
    first.hooks.onAnswer.mockImplementation(() => {
      gemini(chrome, "check");
    });
    gemini(chrome.api, "api");
    peer.receive(answer(lastId(orders)));
    await nextTurn();
    expect(promptsOf(orders)).toEqual(["write", "check"]);
  });

  it("keeps a new request behind those that wait, also between two jobs", async () => {
    const { chrome, orders, peer } = connect();
    gemini(chrome, "app");
    gemini(chrome.api, "api 1");
    peer.receive(answer(lastId(orders)));
    expect(gemini(chrome.api, "api 2").started).toMatchObject({ step: "inLine" });
    await nextTurn();
    expect(promptsOf(orders)).toEqual(["app", "api 1"]);
  });

  it("refuses a request when too many wait", () => {
    const { chrome } = connect();
    gemini(chrome.api, "running");
    for (let index = 0; index < MAX_WAITING_API_JOBS; index += 1) {
      expect(gemini(chrome.api, "waiting").started).toMatchObject({ ok: true });
    }
    expect(gemini(chrome.api, "one too many").started).toMatchObject({ ok: false });
  });

  it("sends nothing for a waiting job that is stopped", async () => {
    const { chrome, orders, peer } = connect();
    gemini(chrome.api, "api");
    const { started } = gemini(chrome, "app");
    if (started.ok) {
      started.stop();
    }
    peer.receive(answer(lastId(orders)));
    await nextTurn();
    expect(orders.map(({ type }) => type)).toEqual(["chatStart"]);
  });

  it("refuses the waiting jobs when the connection is lost", () => {
    const { chrome, peer } = connect();
    const running = gemini(chrome.api, "api");
    const waiting = gemini(chrome, "app");
    peer.closed();
    expect(running.hooks.onFailed).toHaveBeenCalledOnce();
    expect(waiting.hooks.onFailed).toHaveBeenCalledExactlyOnceWith(
      "Connect the Chrome extension first.",
      false,
      "offline",
    );
  });
});

describe("a warning", () => {
  it("stops the site for everyone until a person unlocks it", async () => {
    const { chrome, orders, peer, warnings } = connect();
    const running = gemini(chrome.api, "api");
    const app = gemini(chrome, "app");
    const next = gemini(chrome.api, "api 2");
    running.hooks.onFailed.mockImplementation(() => {
      expect(warnings.read("gemini")).toBe("Limit reached");
    });
    peer.receive(warn(lastId(orders)));
    await nextTurn();
    expect(running.hooks.onFailed).toHaveBeenCalledExactlyOnceWith("Limit reached", true);
    for (const job of [app, next]) {
      expect(job.hooks.onFailed).toHaveBeenCalledExactlyOnceWith("Limit reached", true, "warning");
    }
    expect(promptsOf(orders)).toEqual(["api"]);
    expect(gemini(chrome.api, "later").started).toMatchObject({ ok: false });
    expect(gemini(chrome, "later").started).toMatchObject({ ok: false });
    warnings.unlock("gemini");
    expect(gemini(chrome, "looked").started).toMatchObject({ ok: true });
  });

  it("leaves the jobs of the other site in line", async () => {
    const { chrome, orders, peer } = connect();
    gemini(chrome.api, "api");
    const onTurn = vi.fn();
    const onRefused = vi.fn();
    chrome.start({ onLost: vi.fn(), onReport: vi.fn() }, { onRefused, onTurn, site: "flow" });
    peer.receive(warn(lastId(orders)));
    await nextTurn();
    expect(onRefused).not.toHaveBeenCalled();
    expect(onTurn).toHaveBeenCalledOnce();
  });
});
