import { describe, expect, it, vi } from "vitest";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { createAnswerSource } from "./answer-source";
import type { ChatSource, ChatTask } from "./chat-source";
import { createChatWriter, type ChatMessage } from "./chat-writer";
import { readCodeBlock } from "./read-code-block";

const TARGET = {
  chat: null,
  episodeId: episodeIdSchema.parse("3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41"),
  onOpened: () => undefined,
};

/** Lets every waiting promise run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

const createWriter = (write: (task: ChatTask) => Promise<string>) => {
  let source = createAnswerSource(write);
  const writer = createChatWriter({ onChange: () => undefined, source: () => source });
  const choose = (next: (task: ChatTask) => Promise<string>): void => {
    source = createAnswerSource(next);
  };
  return { choose, writer };
};

const message = (checked = vi.fn()): ChatMessage => ({
  onAnswer: () => ({ onAnswer: checked, prompt: "Check", target: TARGET }),
  prompt: "Write",
  target: TARGET,
});

describe("answer source", () => {
  it("gives the check what came before, and keeps the source of the first message", async () => {
    const tasks: ChatTask[] = [];
    const other = vi.fn(() => Promise.resolve("other"));
    const checked = vi.fn();
    const { choose, writer } = createWriter((task) => {
      tasks.push(task);
      choose(other);
      return Promise.resolve(`\`\`\`json\nanswer ${String(tasks.length)}\n\`\`\``);
    });
    expect(writer.send(message(checked))).toEqual({ ok: true });
    expect(writer.state()).toMatchObject({ state: "working", step: "answering" });
    await settle();
    expect(tasks.map(({ previous, prompt }) => ({ previous, prompt }))).toEqual([
      { previous: [], prompt: "Write" },
      { previous: [{ answer: "answer 1", prompt: "Write" }], prompt: "Check" },
    ]);
    expect(checked).toHaveBeenCalledExactlyOnceWith("answer 2");
    expect(other).not.toHaveBeenCalled();
    expect(writer.state()).toMatchObject({ state: "done" });
  });

  it("ignores a check that answers after the user stopped", async () => {
    const answers: ((text: string) => void)[] = [];
    const checked = vi.fn();
    const { writer } = createWriter(() => new Promise((resolve) => answers.push(resolve)));
    writer.send(message(checked));
    answers[0]?.("first");
    await settle();
    expect(writer.send(message())).toMatchObject({ ok: false });
    writer.stop();
    answers[1]?.("late");
    await settle();
    expect(checked).not.toHaveBeenCalled();
    expect(writer.state()).toEqual({ state: "idle" });
  });
});

describe("a follow-up that cannot start", () => {
  it("is shown as a failure and frees the writer", async () => {
    let starts = 0;
    const source: ChatSource = {
      usesTabgate: false,
      start: (_task, hooks) => {
        starts += 1;
        if (starts === 2) {
          throw new Error("Gone");
        }
        queueMicrotask(() => {
          hooks.onAnswer("first");
        });
        return { ok: true, step: "answering", stop: () => undefined };
      },
    };
    const writer = createChatWriter({ onChange: () => undefined, source: () => source });
    writer.send(message());
    await settle();
    expect(writer.state()).toMatchObject({ problem: "Gone", state: "failed" });
    expect(writer.send(message())).toEqual({ ok: true });
  });
});

describe("the code block of an answer", () => {
  it.each([
    ["with text around it", 'Here:\n```json\n{"a":1}\n```\nDone.', '{"a":1}'],
    ["with CRLF and no language", '```\r\n{"a":1}\r\n```', '{"a":1}'],
    ["with backticks inside a text", '```json\n{"a":"```"}\n```', '{"a":"```"}'],
    ["before a second one", "```\none\n```\n```\ntwo\n```", "one"],
    ["that was cut off", '```json\n{"a":', '```json\n{"a":'],
    ["without a fence", '  {"a":1}\n', '{"a":1}'],
  ])("is read %s", (_name, text, code) => {
    expect(readCodeBlock(text)).toBe(code);
  });
});
