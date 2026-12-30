import { beforeEach, describe, expect, it, vi } from "vitest";
import { createChromeJobs, type ChromeJobs } from "@packages/bridge/extension-link/chrome-jobs";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { geminiChatPathSchema } from "@packages/db/stories/google-paths";
import type { JobOrder, JobReport } from "@packages/protocol/jobs";
import type { Peer } from "@packages/protocol/peer";
import { createChatWriter, type ChatWriter } from "./chat-writer";
import { createGeminiSource } from "./gemini-source";

const EPISODE_ID = episodeIdSchema.parse("3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41");
const CHAT = geminiChatPathSchema.parse("/app/9b17");

let chrome: ChromeJobs;
let writer: ChatWriter;
let orders: JobOrder[];
let gemini: Peer<JobReport>;
const onAnswer = vi.fn();
const onOpened = vi.fn();

const send = (): string => {
  const target = { chat: null, onOpened, episodeId: EPISODE_ID };
  expect(writer.send({ onAnswer, prompt: "Write", target })).toEqual({ ok: true });
  return orders.at(-1)?.id ?? "";
};

beforeEach(() => {
  onAnswer.mockReset();
  onOpened.mockReset();
  chrome = createChromeJobs();
  const source = createGeminiSource(chrome);
  writer = createChatWriter({ onChange: () => undefined, source: () => source });
  orders = [];
  gemini = chrome.onConnected((order) => {
    orders.push(order);
  });
});

describe("chat writer", () => {
  it("puts the answer together and passes on which chat was used", () => {
    const id = send();
    gemini.receive({ id, path: CHAT, type: "chatOpened" });
    gemini.receive({ id, isLast: false, text: "one ", type: "chatAnswerPart" });
    gemini.receive({ id, isLast: true, text: "two", type: "chatAnswerPart" });
    expect(onOpened).toHaveBeenCalledExactlyOnceWith(CHAT);
    expect(onAnswer).toHaveBeenCalledExactlyOnceWith("one two");
    expect(writer.state()).toEqual({ state: "done", episodeId: EPISODE_ID });
  });

  it("shows why an answer cannot be used, and sends nothing by itself", () => {
    onAnswer.mockImplementation(() => {
      throw new Error("No scenes");
    });
    const id = send();
    gemini.receive({ id, isLast: true, text: "{}", type: "chatAnswerPart" });
    expect(writer.state()).toMatchObject({ problem: "No scenes", state: "failed" });
    expect(orders).toHaveLength(1);
    onAnswer.mockReset();
    send();
  });

  it("does not work while another job runs in Chrome", () => {
    const other = chrome.start({ onLost: vi.fn(), onReport: vi.fn() });
    const target = { chat: null, onOpened, episodeId: EPISODE_ID };
    expect(writer.send({ onAnswer, prompt: "Write", target })).toMatchObject({ ok: false });
    if (other.ok) {
      other.job.end();
    }
    send();
  });

  it("starts nothing after a warning until the user continues", () => {
    const id = send();
    gemini.receive({ id, isWarning: true, problem: "Limit reached", type: "chatFailed" });
    const target = { chat: null, onOpened, episodeId: EPISODE_ID };
    expect(writer.send({ onAnswer, prompt: "Write", target })).toMatchObject({ ok: false });
    writer.clear();
    send();
  });

  it("ignores the answer after the user stopped, and gives up when the connection is lost", () => {
    const id = send();
    writer.stop();
    expect(orders.at(-1)).toEqual({ id, type: "chatStop" });
    gemini.receive({ id, isLast: true, text: "late", type: "chatAnswerPart" });
    expect(onAnswer).not.toHaveBeenCalled();
    send();
    gemini.closed();
    expect(writer.state()).toMatchObject({ isWarning: false, state: "failed" });
  });
});
