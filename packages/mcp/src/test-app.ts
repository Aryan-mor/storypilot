import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, vi } from "vitest";
import type { ChatHooks, ChatTask } from "@packages/core/chat/chat-source";
import { createChatWriter } from "@packages/core/chat/chat-writer";
import { createFlowQueue } from "@packages/core/flow-video/flow-queue";
import type { FlowOrder, FlowSource } from "@packages/core/flow-video/flow-source";
import { createPictureMaker } from "@packages/core/pictures/picture-maker";
import type { PictureHooks, PictureTask } from "@packages/core/pictures/picture-source";
import { createPublisher } from "@packages/core/publish/publisher";
import { createRenderQueue } from "@packages/core/render-queue/render-queue";
import { createPictureQueue } from "@packages/core/storyboard/picture-queue";
import { createTakeMaker } from "@packages/core/takes/take-maker";
import { createVideoMaker } from "@packages/core/video/video-maker";
import { createVoiceRecorder } from "@packages/core/voice/recorder";
import { closeDatabase, openDatabase } from "@packages/db/database";
import type { LocalVideoState } from "@packages/local-video/engine-link";
import { createStandInEngine } from "@packages/local-video/stand-in";
import type { PictureFile } from "@packages/pictures/picture-file";
import { FAKE_KEY, startFakePostiz } from "@packages/social/fake-postiz";
import { createPostizClient } from "@packages/social/postiz";
import type { AppServices } from "./app-context";
import { openMcpLink } from "./mcp-link";
import type { TabgateReport } from "./tabgate/tabgate-tools";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../db/migrations");

export const PNG: PictureFile = {
  bytes: Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]),
  mediaType: "image/png",
};

/** Saving a file can take long while the other packages run their tests too. */
const PATIENCE = { interval: 10, timeout: 10_000 };

type VideoOptions = Parameters<typeof createVideoMaker>[0];
type Render = NonNullable<VideoOptions["render"]>;

/** The work that a fake service holds until the test lets it go on. */
const createGate = () => {
  let open: (() => void) | undefined;
  let gate: Promise<void> = Promise.resolve();
  return {
    hold: () => {
      gate = new Promise((resolve) => {
        open = resolve;
      });
    },
    release: () => {
      open?.();
    },
    wait: () => gate,
  };
};

const createToken = () => {
  let saved: string | undefined;
  return {
    read: () => Promise.resolve(saved),
    remove: () => Promise.resolve(),
    write: (token: string) => {
      saved = token;
      return Promise.resolve();
    },
  };
};

/**
 * The app as start-core puts it together, with drawing, writing, speech, rendering and Postiz faked.
 * Nothing is drawn, billed or posted.
 */
export const createTestApp = async () => {
  const root = await mkdtemp(path.join(tmpdir(), "mcp-"));
  const folder = path.join(root, "pictures");
  const db = openDatabase(":memory:", MIGRATIONS);
  const onChange = vi.fn<() => void>();

  const drawings: { hooks: PictureHooks; task: PictureTask }[] = [];
  const pictures = createPictureMaker({
    folder,
    onChange: () => undefined,
    source: () => ({
      usesTabgate: true,
      start: (task, hooks) => {
        drawings.push({ hooks, task });
        return { ok: true, step: "inLine", stop: () => undefined };
      },
    }),
  });
  const queue = createPictureQueue({ db, folder, onChange: () => undefined, pictures });

  const messages: { hooks: ChatHooks; task: ChatTask }[] = [];
  const chat = createChatWriter({
    onChange: () => undefined,
    source: () => ({
      usesTabgate: true,
      start: (task, hooks) => {
        messages.push({ hooks, task });
        return { ok: true, step: "inLine", stop: () => undefined };
      },
    }),
  });

  const speech = createGate();
  const cut: NonNullable<VideoOptions["cut"]> = (_audio, lines) =>
    Promise.resolve(
      lines.map((text) => ({ samples: new Float32Array(1), spans: [], style: "", text })),
    );
  const recordings = path.join(root, "recordings");
  const recorder = createVoiceRecorder({
    cut,
    db,
    folder: recordings,
    onChange: () => undefined,
    speak: async ({ lines }, _signal, onRecording) => {
      await speech.wait();
      await onRecording({ audio: new Uint8Array([1]), lines, mediaType: "audio/wav" });
    },
  });

  const rendering = createGate();
  const render: Render = async (_reel, _voice, { output }) => {
    await rendering.wait();
    await writeFile(output, "video");
  };
  const video = createVideoMaker({
    cut,
    db,
    folders: {
      clips: path.join(root, "flow-videos"),
      fonts: root,
      pictures: folder,
      recordings,
      videos: path.join(root, "videos"),
    },
    onChange: () => undefined,
    render,
  });

  const fake = await startFakePostiz();
  const connection = { isConnected: true };
  const postiz = {
    client: () => createPostizClient({ address: fake.address, key: FAKE_KEY }),
    isConnected: () => connection.isConnected,
  };
  const upload = createGate();
  const publisher = createPublisher({
    client: postiz.client,
    db,
    onChange: () => undefined,
    video: async (episodeId, language) => {
      await upload.wait();
      const state = await video.read(episodeId, language);
      const file = await video.find(episodeId, language);
      return state.video && file
        ? { isCurrent: state.video.isCurrent, key: file.key, path: file.path }
        : undefined;
    },
  });

  const clothes = path.join(root, "clothes.jpg");
  await writeFile(clothes, "clothes");
  const ofEveryKind = { boy: clothes, girl: clothes, man: clothes, woman: clothes };
  const tabgate: TabgateReport = {
    isUsedFor: ["chat", "picture"],
    state: { state: "ready" },
    version: "0.2.0",
  };
  const engine: { state: LocalVideoState } = {
    state: { card: "NVIDIA GeForce RTX 4070", folder: root, state: "ready", warnings: [] },
  };
  const takeEngine = createStandInEngine();
  const takes = createTakeMaker({
    cut,
    db,
    engine: () => ({ engine: takeEngine, takesFolder: path.join(root, "takes") }),
    folders: { logs: path.join(root, "logs"), pictures: folder, recordings },
    onChange: () => undefined,
  });
  const renderQueue = createRenderQueue({
    countdownSeconds: 0,
    db,
    isSendingPost: () => false,
    pollMs: 10,
    power: {
      getIdleSeconds: () => 600,
      keepAwake: () => undefined,
      runAfterAction: () => Promise.resolve(),
    },
    qualityCheck: () => Promise.resolve({ ok: true }),
    readTempC: () => Promise.resolve(55),
    takes,
    video,
  });
  // Flow is faked: nothing is sent and nothing costs credits.
  const flowOrders: FlowOrder[] = [];
  const flowSource: FlowSource = {
    cancel: () => Promise.resolve(),
    check: () => Promise.resolve("app-1"),
    run: async (order, { onSent }) => {
      flowOrders.push(order);
      onSent();
      const file = path.join(root, "flow.mp4");
      await writeFile(file, "video");
      return { file, state: "done" };
    },
  };
  const flowVideos = createFlowQueue({
    clips: path.join(root, "flow-videos"),
    db,
    onChange: () => undefined,
    pictures: folder,
    probe: () => Promise.resolve({ hasAudio: true, seconds: 8 }),
    source: flowSource,
  });
  const services: AppServices = {
    chat,
    clothes: { anime: ofEveryKind, real: ofEveryKind, webtoon: ofEveryKind },
    flowVideos,
    folder,
    localVideo: { read: () => Promise.resolve(engine.state) },
    pictures,
    postiz,
    publisher,
    queue,
    recorder,
    renderQueue,
    tabgate: { read: () => Promise.resolve(tabgate) },
    takes,
    video,
  };

  const link = await openMcpLink({
    context: { db },
    onChange,
    port: 0,
    services,
    store: createToken(),
    version: "1.2.3",
  });
  await link.turnOn();
  const { headers, url } = (
    JSON.parse(link.setup("json") ?? "") as {
      mcpServers: { storypilot: { headers: Record<string, string>; url: string } };
    }
  ).mcpServers.storypilot;
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } }),
  );

  const called = new Set<string>();
  const call = async (name: string, input: Record<string, unknown> = {}) => {
    called.add(name);
    const { content, isError } = await client.callTool({ arguments: input, name });
    const [first] = content;
    return { content, isError: isError ?? false, text: first?.type === "text" ? first.text : "" };
  };

  /** The answer of a tool that has to succeed. */
  const ok = async <Value = unknown>(name: string, input?: Record<string, unknown>) => {
    const { isError, text } = await call(name, input);
    expect({ isError, name, problem: isError ? text : "" }).toEqual({
      isError: false,
      name,
      problem: "",
    });
    return (text === "Done" ? undefined : JSON.parse(text)) as Value;
  };

  /** The problem of a tool that has to fail. */
  const refused = async (name: string, input?: Record<string, unknown>): Promise<string> => {
    const { isError, text } = await call(name, input);
    expect({ isError, name }).toEqual({ isError: true, name });
    return text;
  };

  /** Waits until the status tool no longer says one of these. */
  const settle = async <Status>(
    name: string,
    isBusy: (status: Status) => boolean,
    input?: Record<string, unknown>,
  ): Promise<Status> => {
    await expect.poll(async () => isBusy(await ok<Status>(name, input)), PATIENCE).toBe(false);
    return ok<Status>(name, input);
  };

  let delivered = 0;

  /** Sends the picture that was asked for last, and waits until it is saved. */
  const deliver = async (): Promise<void> => {
    // A queue asks for its next picture only after it has read the files for it.
    await vi.waitFor(() => {
      expect(drawings.length).toBeGreaterThan(delivered);
    }, PATIENCE);
    const count = drawings.length;
    delivered = count;
    drawings.at(-1)?.hooks.onFile(PNG);
    await vi.waitFor(() => {
      // A queue can start the next picture at once, which also means that this one is saved.
      expect(pictures.state().state === "working" && drawings.length === count).toBe(false);
    }, PATIENCE);
  };

  return {
    call,
    called,
    client,
    close: async (): Promise<void> => {
      speech.release();
      rendering.release();
      upload.release();
      flowVideos.close();
      await client.close();
      await link.close();
      await fake.close();
      closeDatabase(db);
      await rm(root, { force: true, maxRetries: 5, recursive: true });
    },
    connection,
    db,
    deliver,
    drawings,
    engine,
    fake,
    flowOrders,
    messages,
    ok,
    onChange,
    pictures,
    refused,
    renderQueue,
    rendering,
    root,
    settle,
    speech,
    tabgate,
    takeEngine,
    takes,
    upload,
  };
};

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;
