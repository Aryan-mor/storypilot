import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSiteDesk } from "./site-desk";

const ORIGIN = "https://flow.google.com";

type Listener = (value: unknown) => void;

interface FakePort {
  isClosed: boolean;
  /** A message from the page to the desk. */
  say: (message: unknown) => void;
  sent: unknown[];
}

interface Order {
  accounts?: string[];
  id: string;
  path: string;
  type: "part" | "start" | "stop";
}

const fakeChrome = () => {
  const calls: string[] = [];
  const ports: FakePort[] = [];
  const tabs = new Map<number, { id: number; url: string }>();
  const updated = new Set<(tabId: number, change: { status: string }) => void>();
  const saved = new Map<string, unknown>();

  const load = (tabId: number): void => {
    queueMicrotask(() => {
      for (const status of ["loading", "complete"]) {
        for (const listener of updated) {
          listener(tabId, { status });
        }
      }
    });
  };

  const connect = () => {
    const messages: Listener[] = [];
    const page: FakePort = {
      isClosed: false,
      say: (message) => {
        for (const listener of messages) {
          listener(message);
        }
      },
      sent: [],
    };
    ports.push(page);
    queueMicrotask(() => {
      page.say({ type: "ready" });
    });
    return {
      disconnect: () => {
        page.isClosed = true;
      },
      onDisconnect: { addListener: () => undefined },
      onMessage: { addListener: (listener: Listener) => messages.push(listener) },
      postMessage: (message: unknown) => page.sent.push(message),
    };
  };

  vi.stubGlobal("chrome", {
    runtime: {},
    storage: {
      session: {
        get: (key: string) => Promise.resolve({ [key]: saved.get(key) }),
        set: (items: Record<string, unknown>) => {
          for (const [key, value] of Object.entries(items)) {
            saved.set(key, value);
          }
          return Promise.resolve();
        },
      },
    },
    tabGroups: { query: () => Promise.resolve([]), update: () => Promise.resolve() },
    tabs: {
      connect,
      create: ({ url }: { url: string }) => {
        const tab = { id: tabs.size + 1, url };
        tabs.set(tab.id, tab);
        calls.push(`create ${url}`);
        return Promise.resolve(tab);
      },
      get: (tabId: number) => Promise.resolve(tabs.get(tabId)),
      group: () => Promise.resolve(1),
      onUpdated: {
        addListener: (listener: (tabId: number, change: { status: string }) => void) =>
          updated.add(listener),
        removeListener: (listener: (tabId: number, change: { status: string }) => void) =>
          updated.delete(listener),
      },
      query: () => Promise.resolve([]),
      reload: (tabId: number) => {
        calls.push("reload");
        load(tabId);
        return Promise.resolve();
      },
      update: (tabId: number, { url }: { url?: string }) => {
        const tab = tabs.get(tabId);
        if (tab && url !== undefined) {
          tab.url = url;
          calls.push(`go ${url}`);
          load(tabId);
        }
        return Promise.resolve(tab);
      },
    },
  });
  return { calls, ports };
};

let chromeFake: ReturnType<typeof fakeChrome>;
const received: unknown[] = [];

const newDesk = () =>
  createSiteDesk<Order, Order>({
    follow:
      ({ end }) =>
      (message) => {
        received.push(message);
        end(message === "done" ? "done" : "failed");
      },
    isStart: (order): order is Order => order.type === "start",
    isStop: ({ type }) => type === "stop",
    onFailed: (_id, problem) => received.push(problem),
    pathOf: ({ path }) => Promise.resolve(path),
    portName: "flow",
    site: { key: "flowTabId", origin: ORIGIN },
    texts: { notOpened: "not opened", tabClosed: "tab closed" },
  });

/** The page of the job that was connected last, once it has everything the app sent. */
const page = async (count: number, sent = 1): Promise<FakePort> => {
  await vi.waitFor(() => {
    expect(chromeFake.ports).toHaveLength(count);
    expect(chromeFake.ports.at(-1)?.sent).toHaveLength(sent);
  });
  const port = chromeFake.ports.at(-1);
  if (!port) {
    throw new Error("No page is connected.");
  }
  return port;
};

const STUCK = { setback: "stuck", type: "setback" };
const WRONG_ACCOUNT = { setback: "wrongAccount", type: "setback" };

beforeEach(() => {
  chromeFake = fakeChrome();
  received.length = 0;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("site desk", () => {
  it("uses the same tab for the next job, and goes to its page", async () => {
    const desk = newDesk();
    desk.receive({ id: "1", path: "/project/a", type: "start" });
    (await page(1)).say("done");
    desk.receive({ id: "2", path: "/project/a", type: "start" });
    (await page(2)).say("done");
    desk.receive({ id: "3", path: "/project/b", type: "start" });
    await page(3);
    expect(chromeFake.calls).toEqual([`create ${ORIGIN}/project/a`, `go ${ORIGIN}/project/b`]);
  });

  it("loads the page again after a job that failed", async () => {
    const desk = newDesk();
    desk.receive({ id: "1", path: "/", type: "start" });
    (await page(1)).say("failed");
    desk.receive({ id: "2", path: "/", type: "start" });
    await page(2);
    expect(chromeFake.calls).toEqual([`create ${ORIGIN}/`, "reload"]);
  });

  it("loads a stuck page again once, and sends it everything again", async () => {
    const desk = newDesk();
    desk.receive({ id: "1", path: "/", type: "start" });
    desk.receive({ id: "1", path: "/", type: "part" });
    const first = await page(1, 2);
    first.say(STUCK);
    first.say("the failure of the first try");
    expect(received).toEqual([]);

    const second = await page(2, 2);
    expect(first.isClosed).toBe(true);
    expect(second.sent).toEqual(first.sent);
    second.say(STUCK);
    second.say("the failure of the second try");
    expect(received).toEqual(["the failure of the second try"]);
    expect(chromeFake.calls).toEqual([`create ${ORIGIN}/`, "reload"]);
  });

  it("asks for each allowed account once", async () => {
    const desk = newDesk();
    const accounts = ["one@example.com", "two@example.com"];
    desk.receive({ accounts, id: "1", path: "/", type: "start" });
    (await page(1)).say(WRONG_ACCOUNT);
    (await page(2)).say(WRONG_ACCOUNT);
    const last = await page(3);
    last.say(WRONG_ACCOUNT);
    last.say("not in your list");
    expect(received).toEqual(["not in your list"]);
    expect(chromeFake.calls).toEqual([
      `create ${ORIGIN}/`,
      `go ${ORIGIN}/?authuser=one%40example.com`,
      `go ${ORIGIN}/?authuser=two%40example.com`,
    ]);
  });

  it("does not try again after the app stopped the job", async () => {
    const desk = newDesk();
    desk.receive({ id: "1", path: "/", type: "start" });
    const first = await page(1);
    desk.receive({ id: "1", path: "/", type: "stop" });
    first.say(STUCK);
    expect(received).toEqual([]);
    expect(chromeFake.calls).toEqual([`create ${ORIGIN}/`]);
  });
});
