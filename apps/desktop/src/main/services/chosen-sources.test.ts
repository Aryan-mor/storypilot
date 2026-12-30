import { afterEach, describe, expect, it, vi } from "vitest";
import type { ChatSource } from "@packages/core/chat/chat-source";
import { createChatWriter } from "@packages/core/chat/chat-writer";
import { createPictureMaker } from "@packages/core/pictures/picture-maker";
import type { PictureSource } from "@packages/core/pictures/picture-source";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { FLOW_SERVICE, GEMINI_SERVICE } from "@packages/services/service-types";
import { serviceStoreSchema, type ServiceStore } from "@packages/services/settings";
import { createChosenSources } from "./chosen-sources";

const ID = "3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41";
const ORDER = {
  references: [],
  request: { prompt: "A boat", shape: "9:16", size: "2k" },
} as const;
const MESSAGE = {
  onAnswer: () => undefined,
  prompt: "Write",
  target: { chat: null, episodeId: episodeIdSchema.parse(ID), onOpened: () => undefined },
};

/** Stands in for tabgate: every job ends with a warning of Google. */
const warned = () => ({ ok: true as const, step: "inLine" as const, stop: () => undefined });
const flow: PictureSource = {
  start: (_task, hooks) => {
    queueMicrotask(() => {
      hooks.onFailed("Unusual activity", true);
    });
    return warned();
  },
  usesTabgate: true,
};
const gemini: ChatSource = {
  start: (_task, hooks) => {
    queueMicrotask(() => {
      hooks.onFailed("Limit reached", true);
    });
    return warned();
  },
  usesTabgate: true,
};

const storeOf = (picture: string, chat: string): ServiceStore =>
  serviceStoreSchema.parse({
    choices: {
      chat: { modelId: "model", serviceId: chat },
      picture: { modelId: "model", serviceId: picture },
    },
    services: [{ id: ID, name: "Mine", secret: "key", type: "openai" }],
  });

let store = storeOf(FLOW_SERVICE, GEMINI_SERVICE);

const sources = createChosenSources({
  flow,
  gemini,
  plugins: () => [],
  quit: new AbortController().signal,
  read: () => store,
  readSettings: () => ({}),
  runtime: { env: {}, file: "" },
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** The service gets the request and refuses it, which shows that the job reached it. */
const stubService = () => {
  const fetchMock = vi.fn<typeof fetch>(() =>
    Promise.resolve(Response.json({ error: { message: "No credits" } }, { status: 402 })),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

describe("a warning of Google", () => {
  it("lets another service draw, and still holds Flow back afterwards", async () => {
    const fetchMock = stubService();
    const pictures = createPictureMaker({
      folder: "",
      onChange: () => undefined,
      source: sources.picture,
    });
    store = storeOf(FLOW_SERVICE, GEMINI_SERVICE);
    pictures.start(ORDER);
    await vi.waitFor(() => {
      expect(pictures.isWarned()).toBe(true);
    });

    store = storeOf(ID, GEMINI_SERVICE);
    expect(pictures.start(ORDER)).toEqual({ ok: true });
    await vi.waitFor(() => {
      expect(pictures.state()).toMatchObject({ isWarning: false, state: "failed" });
    });
    expect(fetchMock).toHaveBeenCalledOnce();

    store = storeOf(FLOW_SERVICE, GEMINI_SERVICE);
    expect(pictures.start(ORDER)).toMatchObject({ ok: false });
  });

  it("lets another service write, and still holds Gemini back afterwards", async () => {
    const fetchMock = stubService();
    const chat = createChatWriter({ onChange: () => undefined, source: sources.chat });
    store = storeOf(FLOW_SERVICE, GEMINI_SERVICE);
    chat.send(MESSAGE);
    await vi.waitFor(() => {
      expect(chat.isWarned()).toBe(true);
    });

    store = storeOf(FLOW_SERVICE, ID);
    expect(chat.send(MESSAGE)).toEqual({ ok: true });
    await vi.waitFor(() => {
      expect(chat.state()).toMatchObject({ isWarning: false, state: "failed" });
    });
    expect(fetchMock).toHaveBeenCalledOnce();

    store = storeOf(FLOW_SERVICE, GEMINI_SERVICE);
    expect(chat.send(MESSAGE)).toMatchObject({ ok: false });
  });
});
