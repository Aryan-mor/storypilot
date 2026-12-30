import { beforeEach, describe, expect, it, vi } from "vitest";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import type { ChatSource } from "./chat-source";
import { createChatWriter, WARNED, type ChatWriter } from "./chat-writer";
import { createFakeChat, type FakeChatStart } from "./fake-chat-source";

const EPISODE_ID = episodeIdSchema.parse("3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41");
const TARGET = { chat: null, episodeId: EPISODE_ID, onOpened: vi.fn() };

let writer: ChatWriter;
let source: ChatSource;
let starts: FakeChatStart[];
const onAnswer = vi.fn();

const send = (): FakeChatStart => {
  expect(writer.send({ onAnswer, prompt: "Write", target: TARGET })).toEqual({ ok: true });
  const last = starts.at(-1);
  if (!last) {
    throw new Error("Nothing was sent.");
  }
  return last;
};

const refused = () => writer.send({ onAnswer, prompt: "Write", target: TARGET });

beforeEach(() => {
  onAnswer.mockReset();
  const chat = createFakeChat();
  ({ source, starts } = chat);
  writer = createChatWriter({ onChange: () => undefined, source: () => source });
});

describe("chat writer", () => {
  it("passes on the answer of the message", () => {
    send().hooks.onAnswer("one two");
    expect(onAnswer).toHaveBeenCalledExactlyOnceWith("one two");
    expect(writer.state()).toEqual({ state: "done", episodeId: EPISODE_ID });
  });

  it("shows why an answer cannot be used, and sends nothing by itself", () => {
    onAnswer.mockImplementation(() => {
      throw new Error("No scenes");
    });
    send().hooks.onAnswer("{}");
    expect(writer.state()).toMatchObject({ problem: "No scenes", state: "failed" });
    expect(starts).toHaveLength(1);
    onAnswer.mockReset();
    send();
  });

  it("sends one message at a time", () => {
    send();
    expect(refused()).toMatchObject({ ok: false });
  });

  it("starts nothing after a warning until the service no longer holds it", () => {
    send().hooks.onFailed("Limit reached", true);
    expect(refused()).toMatchObject({ ok: false });
    writer.stop();
    expect(refused()).toMatchObject({ ok: false });
    writer.warningGone();
    send();
  });

  it("holds back Gemini only, also after switching to another service and back", () => {
    send().hooks.onFailed("Limit reached", true);

    source.usesTabgate = false;
    send().hooks.onAnswer("one two");
    expect(writer.state()).toEqual({ state: "done", episodeId: EPISODE_ID });
    expect(writer.isWarned()).toBe(true);

    source.usesTabgate = true;
    expect(refused()).toEqual({ ok: false, problem: WARNED });
    expect(writer.state()).toMatchObject({ isWarning: true, problem: "Limit reached" });
    expect(starts).toHaveLength(2);
  });

  it("keeps another failure when a warning is gone", () => {
    send().hooks.onFailed("No answer", false);
    writer.warningGone();
    expect(writer.state()).toMatchObject({ problem: "No answer", state: "failed" });
  });

  it("ignores the answer after the user stopped", () => {
    const stopped = send();
    writer.stop();
    expect(stopped.isStopped).toBe(true);
    stopped.hooks.onAnswer("late");
    expect(onAnswer).not.toHaveBeenCalled();
    send();
  });
});
