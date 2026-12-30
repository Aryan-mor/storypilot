import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatHooks, ChatTask } from "@packages/core/chat/chat-source";
import type { PictureHooks, PictureTask } from "@packages/core/pictures/picture-source";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { startStandIn, type StandIn } from "@packages/services/tabgate/stand-in";
import { createTabgateChatSource } from "./tabgate-chat-source";
import { NOT_CONNECTED, NOT_RUNNING } from "./tabgate-job";
import { createTabgateJobs } from "./tabgate-jobs";
import { createTabgatePictureSource } from "./tabgate-picture-source";
import type { TabgateSettings } from "./tabgate-store";
import { standInConnection } from "./test-connection";

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);
const PICTURE = { data: [{ b64Json: Buffer.from(PNG).toString("base64") }] };
const ANSWER = { choices: [{ message: { content: "```json\n{}\n```" } }] };
const TASK: PictureTask = {
  references: [],
  request: { prompt: "A red boat", shape: "9:16", size: "2k" },
};
const CHAT_TASK: ChatTask = {
  previous: [],
  prompt: "Write",
  target: {
    chat: null,
    episodeId: episodeIdSchema.parse("3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41"),
    onOpened: vi.fn(),
  },
};

/** The other packages run their tests at the same time. */
const PATIENCE = { timeout: 5000 };

let standIn: StandIn;
let saved: TabgateSettings | undefined;
let quit: AbortController;

const tools = () => ({
  accounts: () => ["a@example.com"],
  connection: () => saved,
  jobs: createTabgateJobs(quit.signal),
  retryMs: 1,
});

const pictureHooks = () => ({
  onFailed: vi.fn<PictureHooks["onFailed"]>(),
  onFile: vi.fn<PictureHooks["onFile"]>(),
  onStep: vi.fn<PictureHooks["onStep"]>(),
});

const chatHooks = () => ({
  onAnswer: vi.fn<ChatHooks["onAnswer"]>(),
  onFailed: vi.fn<ChatHooks["onFailed"]>(),
  onStep: vi.fn<ChatHooks["onStep"]>(),
});

const draw = (using = tools()) => {
  const hooks = pictureHooks();
  const started = createTabgatePictureSource(using).start(TASK, hooks);
  return { hooks, started };
};

const calls = (ending: string) => standIn.calls.filter(({ path }) => path.endsWith(ending));
const jobPosts = () => standIn.calls.filter(({ path }) => path.startsWith("/v1/"));

beforeEach(async () => {
  standIn = await startStandIn();
  saved = standInConnection(standIn.address);
  quit = new AbortController();
});

afterEach(() => standIn.close());

describe("the sources of tabgate", () => {
  it("start nothing without a connection, and say what to do", () => {
    saved = undefined;
    const refusal = { ok: false, problem: NOT_CONNECTED };
    expect(draw().started).toEqual(refusal);
    expect(createTabgateChatSource(tools()).start(CHAT_TASK, chatHooks())).toEqual(refusal);
    expect(standIn.calls).toEqual([]);
  });

  it("send the accounts, report the steps and return the picture", async () => {
    standIn.jobs.push({ result: PICTURE, steps: ["opening", "making"] });
    const { hooks, started } = draw();
    expect(started).toMatchObject({ ok: true, step: "inLine" });
    await vi.waitFor(() => {
      expect(hooks.onFile).toHaveBeenCalledExactlyOnceWith({ bytes: PNG, mediaType: "image/png" });
    }, PATIENCE);
    expect(hooks.onStep.mock.calls.flat()).toEqual(["opening", "making"]);
    expect(jobPosts()[0]?.headers["x-tabgate-accounts"]).toBe("a@example.com");
  });

  it("read the code block of the answer", async () => {
    standIn.jobs.push({ result: ANSWER });
    const hooks = chatHooks();
    createTabgateChatSource(tools()).start(CHAT_TASK, hooks);
    await vi.waitFor(() => {
      expect(hooks.onAnswer).toHaveBeenCalledExactlyOnceWith("{}");
    }, PATIENCE);
    expect(jobPosts()[0]?.headers["x-tabgate-chat"]).toBe("new");
  });

  it("mark a warning, so that nothing starts until it is lifted in tabgate", async () => {
    standIn.jobs.push({ error: { code: "site_warning", message: "Unusual activity" } });
    const { hooks } = draw();
    await vi.waitFor(() => {
      expect(hooks.onFailed).toHaveBeenCalledExactlyOnceWith("Unusual activity", true);
    }, PATIENCE);
  });

  it("send no key to a server that cannot prove itself", async () => {
    standIn.serverKey = "another";
    const { hooks } = draw();
    await vi.waitFor(() => {
      expect(hooks.onFailed).toHaveBeenCalledOnce();
    }, PATIENCE);
    expect(standIn.calls.filter(({ headers }) => headers.authorization)).toEqual([]);
  });

  it("say that tabgate is not connected when it removed the app", async () => {
    standIn.isRemoved = true;
    const { hooks } = draw();
    await vi.waitFor(() => {
      expect(hooks.onFailed).toHaveBeenCalledExactlyOnceWith(NOT_CONNECTED, false);
    }, PATIENCE);
  });

  it("say that tabgate is not running when a saved connection gets no answer", async () => {
    await standIn.close();
    const { hooks } = draw();
    await vi.waitFor(() => {
      expect(hooks.onFailed).toHaveBeenCalledExactlyOnceWith(NOT_RUNNING, false);
    }, PATIENCE);
    standIn = await startStandIn();
  });

  it.each(["stop", "quit"])("cancel the job in tabgate on %s", async (way) => {
    standIn.jobs.push({ isEndless: true, steps: ["opening"] });
    const using = tools();
    const { hooks, started } = draw(using);
    await vi.waitFor(() => {
      expect(hooks.onStep).toHaveBeenCalledWith("opening");
    }, PATIENCE);
    if (way === "quit") {
      quit.abort();
    } else if (started.ok) {
      started.stop();
    }
    await using.jobs.settled(5000);
    expect(using.jobs.isIdle()).toBe(true);
    expect(calls("/cancel")).toHaveLength(1);
  });
});
