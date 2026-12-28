import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createChromeJobs } from "../extension-link/chrome-jobs";
import type { TokenStore } from "../token";
import { openApiLink, type ApiLink } from "./api-link";

const createMemoryStore = (): TokenStore => {
  let saved: string | undefined;
  return {
    read: () => Promise.resolve(saved),
    remove: () => {
      saved = undefined;
      return Promise.resolve();
    },
    write: (token) => {
      saved = token;
      return Promise.resolve();
    },
  };
};

const chrome = createChromeJobs();
// An extension that takes every order and answers none.
chrome.onConnected(() => undefined);
const onActivity = vi.fn();
let store: TokenStore;
let link: ApiLink;

const open = (): Promise<ApiLink> =>
  openApiLink({ hostName: "The test", jobs: chrome.api, onActivity, port: 0, store });

const readSetup = (): { key: string; url: string } => {
  const text = link.setup() ?? "";
  return {
    key: /API key: (\w+)/.exec(text)?.[1] ?? "",
    url: /Base URL: (\S+)/.exec(text)?.[1] ?? "",
  };
};

const models = async ({ key, url } = readSetup()): Promise<number> => {
  const response = await fetch(`${url}/models`, { headers: { authorization: `Bearer ${key}` } });
  return response.status;
};

beforeEach(async () => {
  store = createMemoryStore();
  link = await open();
});

afterEach(() => link.close());

describe("api link", () => {
  it("is off at first", async () => {
    expect(link.status()).toEqual({ state: "off" });
    expect(link.setup()).toBeUndefined();
    expect(await store.read()).toBeUndefined();
    expect(link.activity()).toEqual({ running: undefined, waiting: 0 });
  });

  it("is on again after a restart, until it is turned off", async () => {
    expect(await link.turnOn()).toEqual({ state: "on" });
    expect(await models()).toBe(200);
    await link.close();
    link = await open();
    expect(link.status()).toEqual({ state: "on" });
    expect(await link.turnOff()).toEqual({ state: "off" });
    expect(await store.read()).toBeUndefined();
  });

  it("locks out the old key when it is renewed", async () => {
    await link.turnOn();
    const old = readSetup();
    await link.renewToken();
    const renewed = readSetup();
    expect(renewed.key).not.toBe(old.key);
    expect(await models({ key: old.key, url: renewed.url })).toBe(401);
    expect(await models(renewed)).toBe(200);
  });

  it("tells what runs, and stops it", async () => {
    await link.turnOn();
    const { key, url } = readSetup();
    onActivity.mockClear();
    const answer = fetch(`${url}/chat/completions`, {
      body: JSON.stringify({ messages: [{ content: "Hi", role: "user" }], model: "gemini-web" }),
      headers: { authorization: `Bearer ${key}` },
      method: "POST",
    });
    await vi.waitFor(() => {
      expect(link.activity().running?.kind).toBe("message");
    });
    link.stop();
    expect((await answer).status).toBe(422);
    expect(link.activity()).toEqual({ running: undefined, waiting: 0 });
    expect(onActivity).toHaveBeenCalled();
  });
});
