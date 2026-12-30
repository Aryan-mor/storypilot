import { once } from "node:events";
import { createServer } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  STAND_IN_APP_ID,
  STAND_IN_KEY,
  startStandIn,
  type StandIn,
} from "@packages/services/tabgate/stand-in";
import type { TabgateState } from "../../shared/tabgate";
import { createTabgateLink, type TabgateLink } from "./tabgate-link";
import type { TabgateSettings, TabgateStore } from "./tabgate-store";

let standIn: StandIn;
let saved: TabgateSettings | undefined;
let changes: TabgateState[];
let link: TabgateLink;
let isRegistered: boolean;

const store: TabgateStore = {
  read: () => Promise.resolve(saved),
  remove: () => {
    saved = undefined;
    return Promise.resolve();
  },
  write: (settings) => {
    saved = settings;
    return Promise.resolve();
  },
};

const createLink = (address: string): TabgateLink =>
  createTabgateLink({
    address,
    isRegistered: () => isRegistered,
    onChange: (state) => changes.push(state),
    pollMs: 5,
    store,
  });

const connection = (): TabgateSettings => ({
  address: standIn.address,
  // eslint-disable-next-line @typescript-eslint/naming-convention -- the name in the saved file
  app_id: STAND_IN_APP_ID,
  chatModel: "gemini-web",
  key: STAND_IN_KEY,
  pictureModel: "flow-image",
});

const manual = (key: string = STAND_IN_KEY) => ({
  address: standIn.address,
  chatModel: "",
  key,
  pictureModel: "other-picture",
});

const keyedCalls = () => standIn.calls.filter(({ headers }) => headers.authorization);

const connected = async (): Promise<void> => {
  await link.connect();
  standIn.answerConnect(true);
  await vi.waitFor(() => {
    expect(changes.at(-1)).toMatchObject({ state: "ready" });
  });
};

beforeEach(async () => {
  standIn = await startStandIn();
  saved = undefined;
  changes = [];
  isRegistered = true;
  link = createLink(standIn.address);
});

afterEach(async () => {
  link.close();
  await standIn.close();
});

describe("how tabgate is", () => {
  it("is not installed, or only not running, when nothing answers", async () => {
    await standIn.close();
    isRegistered = false;
    await expect(link.read()).resolves.toEqual({ hasConnection: false, state: "notInstalled" });
    isRegistered = true;
    await expect(link.read()).resolves.toMatchObject({ state: "notRunning" });
  });

  it("tells another program apart", async () => {
    const other = createServer((_request, response) => {
      response.end("<html>");
    }).listen(0, "127.0.0.1");
    await once(other, "listening");
    const bound = other.address();
    const port = typeof bound === "object" && bound ? bound.port : 0;
    const state = await createLink(`http://127.0.0.1:${String(port)}`).read();
    expect(state.state).toBe("otherProgram");
    other.closeAllConnections();
    other.close();
  });

  it("is too old below the first API version", async () => {
    standIn.apiVersion = 0;
    await expect(link.read()).resolves.toMatchObject({ state: "tooOld" });
  });

  it("gives the version of the tabgate that answered", async () => {
    saved = connection();
    const { state, version } = await link.readWithVersion();
    expect(state.state).toBe("ready");
    expect(version).toEqual(expect.any(String));
    await standIn.close();
    await expect(link.readWithVersion()).resolves.toMatchObject({ version: null });
  });

  it("is not connected without a saved key", async () => {
    await expect(link.read()).resolves.toEqual({
      hasConnection: false,
      problem: "",
      state: "notConnected",
    });
    expect(keyedCalls()).toEqual([]);
  });

  it.each([
    ["connected", "ready"],
    ["offline", "chromeOffline"],
    ["unpaired", "chromeNotPaired"],
  ] as const)("follows Chrome: %s is %s", async (chrome, state) => {
    saved = connection();
    standIn.chrome = chrome;
    await expect(link.read()).resolves.toEqual({ hasConnection: true, state });
  });

  it("shows a warning, and never lifts it", async () => {
    saved = connection();
    standIn.warnings = [{ id: "1", message: "Unusual activity", site: "flow" }];
    await expect(link.read()).resolves.toEqual({
      hasConnection: true,
      state: "warning",
      warnings: [{ message: "Unusual activity", site: "flow" }],
    });
    expect(standIn.calls.filter(({ path }) => path.includes("warnings"))).toEqual([]);
  });

  it("says when the connection was removed", async () => {
    saved = connection();
    standIn.isRemoved = true;
    await expect(link.read()).resolves.toEqual({ hasConnection: true, state: "removed" });
    expect(keyedCalls()).toEqual([]);
  });

  it("sends no key to a server that cannot prove it knows it", async () => {
    saved = connection();
    standIn.serverKey = "another";
    await expect(link.read()).resolves.toMatchObject({ state: "otherProgram" });
    expect(keyedCalls()).toEqual([]);
  });

  it("reports only a change", async () => {
    await link.read();
    await link.read();
    expect(changes).toHaveLength(1);
  });
});

describe("connecting", () => {
  it("shows the code, and saves the key after the person allowed", async () => {
    await expect(link.connect()).resolves.toEqual({ ok: true });
    expect(changes.at(-1)).toEqual({ code: "K7QM", hasConnection: false, state: "waiting" });
    expect(saved).toBeUndefined();
    standIn.answerConnect(true);
    await vi.waitFor(() => {
      expect(changes.at(-1)).toEqual({ hasConnection: true, state: "ready" });
    });
    expect(saved).toEqual(connection());
  });

  it("says when the person said no", async () => {
    await link.connect();
    standIn.answerConnect(false);
    await vi.waitFor(() => {
      expect(changes.at(-1)).toEqual({
        hasConnection: false,
        problem: "StoryPilot was not allowed in tabgate.",
        state: "notConnected",
      });
    });
    expect(saved).toBeUndefined();
  });

  it("stops waiting on cancel, and takes up the same request again", async () => {
    await link.connect();
    await link.cancelConnect();
    expect(changes.at(-1)).toMatchObject({ state: "notConnected" });
    await link.connect();
    expect(standIn.calls.filter(({ path }) => path === "/tabgate/v1/connect")).toHaveLength(1);
    standIn.answerConnect(true);
    await vi.waitFor(() => {
      expect(saved).toBeDefined();
    });
  });

  it("says when nothing answers", async () => {
    await standIn.close();
    await expect(link.connect()).resolves.toEqual({
      ok: false,
      problem: "tabgate did not answer.",
    });
  });

  it("forgets the key on disconnect, also in tabgate", async () => {
    await connected();
    await expect(link.disconnect()).resolves.toEqual({ ok: true });
    expect(saved).toBeUndefined();
    expect(standIn.calls.some(({ method }) => method === "DELETE")).toBe(true);
    expect(changes.at(-1)).toMatchObject({ state: "notConnected" });
  });

  it("forgets the key on disconnect when tabgate is gone", async () => {
    saved = connection();
    await standIn.close();
    await expect(link.disconnect()).resolves.toEqual({ ok: true });
    expect(saved).toBeUndefined();
  });
});

describe("entering address and key", () => {
  it("saves what tabgate accepts, with its own model names where none is given", async () => {
    await expect(link.save(manual())).resolves.toEqual({ ok: true });
    expect(saved).toEqual({ ...connection(), pictureModel: "other-picture" });
  });

  it("names the key for setting up by hand", async () => {
    await link.save(manual("a-setup-key"));
    const prove = standIn.calls.find(({ path }) => path === "/tabgate/v1/prove");
    expect(prove?.body).toContain('"app_id":"setup"');
  });

  it("saves nothing for a server that does not know the key", async () => {
    standIn.serverKey = "another";
    await expect(link.save(manual())).resolves.toMatchObject({ ok: false });
    expect(saved).toBeUndefined();
    expect(keyedCalls()).toEqual([]);
  });

  it("refuses plain http to another computer", async () => {
    const input = { ...manual(), address: "http://example.com:47652" };
    await expect(link.save(input)).resolves.toEqual({
      ok: false,
      problem: "Use https, except on this computer",
    });
    expect(standIn.calls).toEqual([]);
  });
});
