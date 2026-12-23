import { once } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WebSocket, WebSocketServer } from "ws";
import {
  openExtensionLink,
  type ExtensionLink,
  type ExtensionStatus,
} from "@packages/core/extension-link/extension-link";
import type { Pairing } from "@packages/core/extension-link/pairing";
import type { PictureOrder, PictureReport } from "@packages/protocol/pictures";
import { randomHex } from "@packages/protocol/proof";
import { createAppLink } from "./app-link";
import type { LinkState } from "./link-state";

const ORIGIN = `chrome-extension://${"a".repeat(32)}`;
const OTHER_ORIGIN = `chrome-extension://${"b".repeat(32)}`;
const MINUTES = 60 * 1000;

const PICTURE_ID = "3f0e7a52-6c1b-4d8e-9a57-0b6f2c4d8e19";
const ORDER: PictureOrder = { id: PICTURE_ID, type: "pictureStop" };
const REPORT: PictureReport = { id: PICTURE_ID, step: "making", type: "pictureStep" };

/** Takes notes of what one side gets, and lets the test send from it. */
const createWorker = <Incoming, Outgoing>() => {
  const worker = {
    closed: 0,
    connect: (send: (message: Outgoing) => void) => {
      worker.send = send;
      return {
        closed: () => {
          worker.closed += 1;
        },
        receive: (message: Incoming) => {
          worker.received.push(message);
        },
      };
    },
    received: [] as Incoming[],
    send: undefined as ((message: Outgoing) => void) | undefined,
  };
  return worker;
};

const createStore = <Value>() => {
  const store = {
    read: () => Promise.resolve(store.value),
    remove: () => {
      store.value = undefined;
      return Promise.resolve();
    },
    value: undefined as undefined | Value,
    write: (value: Value) => {
      store.value = value;
      return Promise.resolve();
    },
  };
  return store;
};

let appStore: ReturnType<typeof createStore<Pairing>>;
let app: ExtensionLink;
let appStates: ExtensionStatus["state"][];
let appWorker: ReturnType<typeof createWorker<PictureReport, PictureOrder>>;

const openApp = (port = 0): Promise<ExtensionLink> =>
  openExtensionLink({
    onConnected: appWorker.connect,
    onStatus: ({ state }) => {
      appStates.push(state);
    },
    port,
    store: appStore,
  });

const openSocket = (port: number, origin: string): Promise<WebSocket> =>
  new Promise((resolve, reject) => {
    const socket = new WebSocket(`ws://127.0.0.1:${port}`, { origin });
    socket.on("open", () => {
      resolve(socket);
    });
    socket.on("error", reject);
  });

const createExtension = (origin = ORIGIN) => {
  const store = createStore<string>();
  const states: LinkState[] = [];
  const worker = createWorker<PictureOrder, PictureReport>();
  const link = createAppLink({
    onConnected: worker.connect,
    onState: (state) => {
      states.push(state);
    },
    openSocket: () => openSocket(app.port, origin),
    store,
  });
  return { link, state: () => states.at(-1), store, worker };
};

const wrongCode = (code: string): string => (code === "000000" ? "111111" : "000000");

beforeEach(async () => {
  appStore = createStore<Pairing>();
  appStates = [];
  appWorker = createWorker();
  app = await openApp();
});

afterEach(() => {
  vi.useRealTimers();
  app.close();
});

describe("pairing", () => {
  it("connects both sides and keeps the same secret on each", async () => {
    const { link, state, store } = createExtension();
    expect(await link.pair(app.startPairing().code)).toBeUndefined();
    expect(state()).toBe("connected");
    await vi.waitFor(() => {
      expect(app.status()).toEqual({ state: "connected" });
    });
    expect(appStore.value).toEqual({ origin: ORIGIN, secret: store.value });
  });

  it("refuses a wrong code, and even the right one after five wrong tries", async () => {
    const { link, store } = createExtension();
    const { code } = app.startPairing();
    for (let count = 0; count < 5; count += 1) {
      expect(await link.pair(wrongCode(code))).toBe("codeWrong");
    }
    expect(await link.pair(code)).toBe("codeExpired");
    expect([store.value, appStore.value]).toEqual([undefined, undefined]);
  });

  it("refuses a code that was used or is too old", async () => {
    const { code } = app.startPairing();
    expect(await createExtension().link.pair(code)).toBeUndefined();
    expect(await createExtension(OTHER_ORIGIN).link.pair(code)).toBe("codeExpired");

    const old = app.startPairing();
    vi.useFakeTimers({ now: Date.now() + 5 * MINUTES, toFake: ["Date"] });
    expect(await createExtension().link.pair(old.code)).toBe("codeExpired");
  });

  it("does not pair when the app cannot save the secret", async () => {
    const { link, store } = createExtension();
    appStore.write = () => Promise.reject(new Error("No safe place"));
    expect(await link.pair(app.startPairing().code)).toBe("notSaved");
    expect(store.value).toBeUndefined();
    expect(app.status()).toEqual({ state: "unpaired" });
  });

  it("disconnects the extension that was paired before", async () => {
    const first = createExtension();
    const second = createExtension(OTHER_ORIGIN);
    await first.link.pair(app.startPairing().code);
    await second.link.pair(app.startPairing().code);
    await vi.waitFor(() => {
      expect(first.state()).toBe("unpaired");
    });
    expect(first.store.value).toBeUndefined();
    expect(app.status()).toEqual({ state: "connected" });
  });
});

describe("connecting again", () => {
  it("works without a new code after the app restarts", async () => {
    const { link, state } = createExtension();
    await link.pair(app.startPairing().code);
    app.close();
    await vi.waitFor(() => {
      expect(state()).toBe("offline");
    });
    app = await openApp();
    expect(app.status()).toEqual({ state: "offline" });
    await link.connect();
    expect(state()).toBe("connected");
  });

  it("keeps the newest connection when the browser restarts its worker", async () => {
    const { link, store } = createExtension();
    await link.pair(app.startPairing().code);
    const restarted = createExtension();
    restarted.store.value = store.value;
    await restarted.link.connect();
    await vi.waitFor(() => {
      expect(appStates.filter((state) => state === "connected")).toHaveLength(2);
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(app.status()).toEqual({ state: "connected" });
  });

  it("refuses another secret and another extension", async () => {
    const { link, store } = createExtension();
    await link.pair(app.startPairing().code);
    const wrongSecret = createExtension();
    wrongSecret.store.value = randomHex();
    await wrongSecret.link.connect();
    const wrongOrigin = createExtension(OTHER_ORIGIN);
    wrongOrigin.store.value = store.value;
    await wrongOrigin.link.connect();
    expect([wrongSecret.state(), wrongOrigin.state()]).toEqual(["unpaired", "unpaired"]);
    expect(app.status()).toEqual({ state: "connected" });
  });

  it("forgets the secret when the app removes the pairing", async () => {
    const { link, state, store } = createExtension();
    await link.pair(app.startPairing().code);
    await app.unpair();
    await vi.waitFor(() => {
      expect(state()).toBe("unpaired");
    });
    expect([store.value, appStore.value]).toEqual([undefined, undefined]);
    expect(app.status()).toEqual({ state: "unpaired" });
  });
});

describe("work", () => {
  it("goes both ways and ends with the connection", async () => {
    const { link, worker } = createExtension();
    await link.pair(app.startPairing().code);
    await vi.waitFor(() => {
      expect(appWorker.send).toBeDefined();
    });
    appWorker.send?.(ORDER);
    worker.send?.(REPORT);
    await vi.waitFor(() => {
      expect([worker.received, appWorker.received]).toEqual([[ORDER], [REPORT]]);
    });
    app.close();
    await vi.waitFor(() => {
      expect([worker.closed, appWorker.closed]).toEqual([1, 1]);
    });
  });
});

describe("strangers", () => {
  it("lets no website open a socket", async () => {
    await expect(openSocket(app.port, "https://example.com")).rejects.toThrow("401");
  });

  it("gives nothing away to a program that pretends to be the app", async () => {
    const heard: string[] = [];
    const fake = new WebSocketServer({ host: "127.0.0.1", port: 0 });
    fake.on("connection", (socket) => {
      socket.on("message", (data: Buffer) => {
        heard.push(data.toString());
        socket.send(JSON.stringify({ nonce: randomHex(), proof: randomHex(), type: "challenge" }));
      });
    });
    await once(fake, "listening");
    const address = fake.address();
    const port = typeof address === "object" && address ? address.port : 0;
    const store = createStore<string>();
    store.value = randomHex();
    const states: LinkState[] = [];
    const link = createAppLink({
      onConnected: createWorker<PictureOrder, PictureReport>().connect,
      onState: (state) => {
        states.push(state);
      },
      openSocket: () => openSocket(port, ORIGIN),
      store,
    });
    await link.connect();
    fake.close();
    expect(states).toEqual(["unpaired"]);
    expect(heard).toEqual([expect.stringContaining('"type":"connect"')]);
    expect(heard.join("")).not.toContain(store.value);
  });

  it("explains a port that another program uses", async () => {
    const second = await openApp(app.port);
    expect(second.status()).toEqual({
      problem: `Another program is using port ${app.port}. Close it, then start StoryPilot again.`,
      state: "unavailable",
    });
  });
});
