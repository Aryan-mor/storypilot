import { request } from "node:http";
import { APIError } from "openai";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { geminiChatPathSchema } from "@packages/protocol/chat";
import type { Conversation, ConversationStore } from "./chat/conversations";
import { startFakeExtension, TOKEN, type FakeExtension } from "./fake-extension";

const model = "gemini-web";
const hello = { messages: [{ content: "Hello", role: "user" as const }], model };

let gemini: FakeExtension;

beforeEach(async () => {
  gemini = await startFakeExtension();
});

afterEach(() => gemini.door.close());

const failureOf = async (promise: PromiseLike<unknown>): Promise<APIError> => {
  try {
    await promise;
  } catch (error) {
    if (error instanceof APIError) {
      return error;
    }
    throw error;
  }
  throw new Error("It did not fail.");
};

const drain = async (stream: AsyncIterable<unknown>): Promise<void> => {
  const chunks: unknown[] = [];
  for await (const chunk of stream) {
    chunks.push(chunk);
  }
};

const chat = async (...contents: string[]): Promise<string> => {
  const messages = contents.map((content, index) => ({
    content,
    role: index % 2 === 0 ? ("user" as const) : ("assistant" as const),
  }));
  const result = await gemini.client.chat.completions.create({ messages, model });
  return result.choices[0]?.message.content ?? "";
};

const sentChats = (): [string | undefined, string][] =>
  gemini.messages.map((message) => [message.chat, message.prompt]);

const messageCount = (count: number) =>
  vi.waitFor(() => {
    expect(gemini.messages).toHaveLength(count);
  });

const failLast = (isWarning = false): void => {
  const order = gemini.messages.at(-1);
  if (order) {
    gemini.fail(order, isWarning);
  }
};

/** Sends a request, leaves once the extension got it, and waits until the server noticed. */
const leave = async (count: number): Promise<void> => {
  const controller = new AbortController();
  const sent = gemini.client.chat.completions.create(hello, { signal: controller.signal });
  const failed = expect(sent).rejects.toThrow();
  await messageCount(count);
  await new Promise((resolve) => setTimeout(resolve, 50));
  controller.abort();
  await failed;
  await new Promise((resolve) => setTimeout(resolve, 100));
};

describe("chat completions", () => {
  it("lists the model and answers, then goes on in the same chat", async () => {
    const models = await gemini.client.models.list();
    expect(models.data.map(({ id }) => id)).toEqual([model, "flow-image"]);
    expect(await chat("Hello")).toBe("answer 1");
    expect(await chat("Hello", "answer 1", "And then?")).toBe("answer 2");
    expect(sentChats()).toEqual([
      [undefined, "Hello"],
      ["/app/chat1", "And then?"],
    ]);
  });

  it("starts a new chat with everything when the history is not one that it knows", async () => {
    await chat("Hello");
    await chat("Hello", "something else", "And then?");
    expect(sentChats().at(-1)).toEqual([
      undefined,
      "User: Hello\n\nAssistant: something else\n\nUser: And then?",
    ]);
  });

  it("puts system messages first", async () => {
    await gemini.client.chat.completions.create({
      messages: [
        { content: "Hi", role: "user" },
        { content: "Be short", role: "developer" },
        { content: [{ text: "Go", type: "text" }], role: "user" },
      ],
      model,
    });
    expect(gemini.messages[0]?.prompt).toBe("System: Be short\n\nUser: Hi\n\nUser: Go");
  });

  it("streams the answer", async () => {
    const stream = gemini.client.chat.completions.stream(hello);
    expect(await stream.finalContent()).toBe("answer 1");
  });
});

describe("responses", () => {
  it("goes on after the response that is named, and only after the last one", async () => {
    const first = await gemini.client.responses.create({ input: "Hello", model });
    expect(first.output_text).toBe("answer 1");
    const second = await gemini.client.responses.create({
      input: "And then?",
      instructions: "Be short",
      model,
      // eslint-disable-next-line @typescript-eslint/naming-convention -- the name in the API
      previous_response_id: first.id,
    });
    expect(second.output_text).toBe("answer 2");
    expect(sentChats().at(-1)).toEqual(["/app/chat1", "Be short\n\nAnd then?"]);
    const moved = await failureOf(
      gemini.client.responses.create({
        input: "Other way",
        model,
        // eslint-disable-next-line @typescript-eslint/naming-convention -- the name in the API
        previous_response_id: first.id,
      }),
    );
    expect([moved.status, moved.code]).toEqual([400, "conversation_moved_on"]);
    const unknown = await failureOf(
      // eslint-disable-next-line @typescript-eslint/naming-convention -- the name in the API
      gemini.client.responses.create({ input: "?", model, previous_response_id: "resp_none" }),
    );
    expect([unknown.status, unknown.code]).toEqual([404, "conversation_not_found"]);
    expect(gemini.messages).toHaveLength(2);
  });

  it("streams, and takes over a chat as a conversation", async () => {
    const conversation = await gemini.client.conversations.create({
      // eslint-disable-next-line @typescript-eslint/naming-convention -- the name in the API
      metadata: { gemini_chat: "/app/mine" },
    });
    const stream = gemini.client.responses.stream({
      conversation: conversation.id,
      input: "Go on",
      model,
    });
    expect((await stream.finalResponse()).output_text).toBe("answer 1");
    expect(sentChats()).toEqual([["/app/mine", "Go on"]]);
    const read = await gemini.client.conversations.retrieve(conversation.id);
    // eslint-disable-next-line @typescript-eslint/naming-convention -- the name in the API
    expect(read.metadata).toEqual({ gemini_chat: "/app/mine" });
  });

  it("answers one message of a conversation at a time", async () => {
    const { id } = await gemini.client.conversations.create();
    gemini.pace = "preparing";
    const first = gemini.client.responses.create({ conversation: id, input: "One", model });
    const answered = first.then((response) => response.output_text);
    await messageCount(1);
    const busy = await failureOf(
      gemini.client.responses.create({ conversation: id, input: "Two", model }, { maxRetries: 0 }),
    );
    expect([busy.status, busy.code]).toEqual([409, "conversation_busy"]);
    const [order] = gemini.messages;
    if (order) {
      gemini.answer(order);
    }
    expect(await answered).toBe("answer 1");
    expect(gemini.messages).toHaveLength(1);
  });
});

describe("failures", () => {
  it("never sends again what failed after it was sent", async () => {
    gemini.pace = "preparing";
    const failed = failureOf(gemini.client.chat.completions.create(hello));
    await messageCount(1);
    failLast();
    const error = await failed;
    expect([error.status, error.code]).toEqual([422, "page_failed"]);
    expect(gemini.messages).toHaveLength(1);
  });

  it("no longer takes the history for a chat that got a message without an answer", async () => {
    await chat("Hello");
    gemini.pace = "preparing";
    const failed = failureOf(chat("Hello", "answer 1", "And then?"));
    await messageCount(2);
    failLast();
    await failed;
    gemini.pace = "answer";
    await chat("Hello", "answer 1", "Something else");
    expect(sentChats().at(-1)).toEqual([
      undefined,
      "User: Hello\n\nAssistant: answer 1\n\nUser: Something else",
    ]);
  });

  it("keeps the chat of a conversation whose first message failed", async () => {
    const { id } = await gemini.client.conversations.create();
    gemini.pace = "preparing";
    const failed = failureOf(
      gemini.client.responses.create({ conversation: id, input: "One", model }),
    );
    await messageCount(1);
    const [order] = gemini.messages;
    gemini.extension.receive({
      id: order?.id ?? "",
      path: geminiChatPathSchema.parse("/app/first"),
      type: "chatOpened",
    });
    failLast();
    await failed;
    gemini.pace = "answer";
    await gemini.client.responses.create({ conversation: id, input: "Two", model });
    expect(sentChats().at(-1)).toEqual(["/app/first", "Two"]);
  });

  it("stops everything after a warning, also in an open stream", async () => {
    gemini.pace = "preparing";
    const stream = await gemini.client.chat.completions.create({ ...hello, stream: true });
    const failed = failureOf(drain(stream));
    await messageCount(1);
    failLast(true);
    expect((await failed).code).toBe("site_warning");
    const refused = await failureOf(gemini.client.chat.completions.create(hello));
    expect([refused.status, refused.code]).toEqual([403, "site_warning"]);
    expect(gemini.messages).toHaveLength(1);
  });

  it("gives a stream of responses the code of a failure", async () => {
    gemini.pace = "preparing";
    const stream = await gemini.client.responses.create({ input: "Hi", model, stream: true });
    const failed = failureOf(drain(stream));
    await messageCount(1);
    failLast();
    expect((await failed).code).toBe("page_failed");
  });

  it("may be tried again while nothing was sent", async () => {
    gemini.extension.closed();
    const error = await failureOf(gemini.client.chat.completions.create(hello));
    expect([error.status, error.code]).toEqual([503, "extension_offline"]);
    expect(error.headers?.get("x-should-retry")).toBeNull();
  });

  it("refuses what it cannot do", async () => {
    const tools = [{ function: { name: "f" }, type: "function" as const }];
    const requests = [
      gemini.client.chat.completions.create({ ...hello, tools }),
      gemini.client.chat.completions.create({ ...hello, n: 2 }),
      gemini.client.chat.completions.create({ ...hello, model: "gpt-4" }),
      gemini.client.chat.completions.create({
        messages: [{ content: "a".repeat(31_001), role: "user" }],
        model,
      }),
      gemini.client.chat.completions.create({
        messages: [{ content: "  ", role: "user" }],
        model,
      }),
    ];
    const codes = [];
    for (const failed of requests) {
      codes.push((await failureOf(failed)).code);
    }
    expect(codes).toEqual([
      "unsupported_parameter",
      "unsupported_parameter",
      "model_not_found",
      "context_length_exceeded",
      "invalid_request",
    ]);
    expect(gemini.messages).toHaveLength(0);
  });

  it("refuses pictures and a JSON schema on both chat requests", async () => {
    const schema = { name: "s", schema: { type: "object" }, type: "json_schema" as const };
    const picture = { detail: "auto" as const, type: "input_image" as const };
    const requests = [
      gemini.client.chat.completions.create({
        // eslint-disable-next-line @typescript-eslint/naming-convention -- the field name of OpenAI
        messages: [{ content: [{ image_url: { url: "x" }, type: "image_url" }], role: "user" }],
        model,
      }),
      gemini.client.responses.create({
        // eslint-disable-next-line @typescript-eslint/naming-convention -- the field name of OpenAI
        input: [{ content: [{ ...picture, image_url: "x" }], role: "user" }],
        model,
      }),
      gemini.client.chat.completions.create({
        ...hello,
        // eslint-disable-next-line @typescript-eslint/naming-convention -- the field name of OpenAI
        response_format: { json_schema: schema, type: "json_schema" },
      }),
      gemini.client.responses.create({ input: "Hi", model, text: { format: schema } }),
    ];
    for (const failed of requests) {
      const error = await failureOf(failed);
      expect([error.status, error.code]).toEqual([400, "unsupported_parameter"]);
    }
    expect(gemini.messages).toHaveLength(0);
  });

  it("drops the answer of a new chat that does not know the old one", async () => {
    await chat("Hello");
    gemini.pace = "preparing";
    const failed = failureOf(chat("Hello", "answer 1", "And then?"));
    await messageCount(2);
    const [, order] = gemini.messages;
    if (order) {
      gemini.answer(order, "lost", "/app/other");
    }
    const error = await failed;
    expect([error.status, error.code]).toEqual([404, "conversation_not_found"]);
    expect(gemini.stopped).toEqual([order?.id]);
    gemini.pace = "answer";
    await chat("Hello", "answer 1", "And then?");
    expect(sentChats().at(-1)?.[0]).toBeUndefined();
  });
});

describe("a request that waits in line", () => {
  const second = { messages: [{ content: "Second", role: "user" as const }], model };

  /** Starts one request that Gemini works on and one that waits behind it. */
  const fillLine = async (signal?: AbortSignal) => {
    gemini.pace = "preparing";
    const first = gemini.client.chat.completions.create(hello, { maxRetries: 0 });
    const running = first.then(undefined, () => undefined);
    await messageCount(1);
    const waiting = gemini.client.chat.completions.create(second, { maxRetries: 0, signal });
    const failed = failureOf(waiting);
    await new Promise((resolve) => setTimeout(resolve, 50));
    return { failed, running };
  };

  it("is never sent when its caller leaves", async () => {
    const controller = new AbortController();
    const { failed, running } = await fillLine(controller.signal);
    controller.abort();
    await failed;
    await new Promise((resolve) => setTimeout(resolve, 100));
    const [order] = gemini.messages;
    if (order) {
      gemini.answer(order);
    }
    await running;
    expect(gemini.messages).toHaveLength(1);
  });

  it("fails without being sent when the site warns", async () => {
    const { failed, running } = await fillLine();
    failLast(true);
    const error = await failed;
    expect([error.status, error.code]).toEqual([403, "site_warning"]);
    await running;
    expect(gemini.messages).toHaveLength(1);
  });

  it("may be tried again when the extension goes away", async () => {
    const { failed, running } = await fillLine();
    gemini.extension.closed();
    const error = await failed;
    expect([error.status, error.code]).toEqual([503, "extension_offline"]);
    await running;
    expect(gemini.messages).toHaveLength(1);
  });
});

describe("a caller that leaves", () => {
  it("is cancelled while nothing was typed yet", async () => {
    gemini.pace = "opening";
    await leave(1);
    expect(gemini.stopped).toHaveLength(1);
    gemini.pace = "answer";
    expect(await chat("Hello")).toBe("answer 2");
    expect(gemini.messages).toHaveLength(2);
  });

  it("gets the same answer when it asks again, and the message goes out once", async () => {
    gemini.pace = "preparing";
    await leave(1);
    const again = chat("Hello");
    await new Promise((resolve) => setTimeout(resolve, 100));
    const [order] = gemini.messages;
    if (order) {
      gemini.answer(order, "kept");
    }
    expect(await again).toBe("kept");
    expect(gemini.stopped).toHaveLength(0);
    gemini.pace = "answer";
    expect(await chat("Hello")).toBe("answer 2");
  });

  it("gets an answer that came while it was away", async () => {
    gemini.pace = "preparing";
    await leave(1);
    const [order] = gemini.messages;
    if (order) {
      gemini.answer(order, "kept");
    }
    expect(await chat("Hello")).toBe("kept");
    expect(gemini.messages).toHaveLength(1);
  });
});

describe("the server", () => {
  const statusOf = (headers: Record<string, string>): Promise<number | undefined> =>
    new Promise((resolve, reject) => {
      const url = `${gemini.url}/models`;
      request(url, { headers }, (response) => {
        response.resume();
        resolve(response.statusCode);
      })
        .on("error", reject)
        .end();
    });

  it("lets only a program on this computer with the key in", async () => {
    const authorization = `Bearer ${TOKEN}`;
    expect(await statusOf({ authorization })).toBe(200);
    expect(await statusOf({ authorization: "Bearer wrong" })).toBe(401);
    expect(await statusOf({})).toBe(401);
    expect(await statusOf({ authorization, origin: "https://example.com" })).toBe(403);
    expect(await statusOf({ authorization, host: "example.com" })).toBe(403);
  });

  it("remembers the chats after a restart", async () => {
    let saved: readonly Conversation[] = [];
    const store: ConversationStore = {
      read: () => saved,
      write: (conversations) => {
        saved = conversations;
      },
    };
    await gemini.door.close();
    gemini = await startFakeExtension({ conversations: store });
    await chat("Hello");
    expect(JSON.stringify(saved)).not.toContain("Hello");
    await gemini.door.close();
    gemini = await startFakeExtension({ conversations: store });
    await chat("Hello", "answer 1", "And then?");
    expect(sentChats()).toEqual([["/app/chat1", "And then?"]]);
  });
});

describe("stopping", () => {
  const runs = (waiting: number) =>
    vi.waitFor(() => {
      expect(gemini.door.activity()).toEqual({
        running: { kind: "message", step: "preparing" },
        waiting,
      });
    });

  beforeEach(() => {
    gemini.pace = "preparing";
  });

  it("does not let the library send a stopped message again", async () => {
    const failed = failureOf(gemini.client.chat.completions.create(hello));
    await runs(0);
    gemini.door.stop();
    const { code, status } = await failed;
    expect([status, code]).toEqual([422, "request_stopped"]);
    expect(gemini.messages).toHaveLength(1);
    expect(gemini.stopped).toHaveLength(1);
    expect(gemini.door.activity()).toEqual({ running: undefined, waiting: 0 });
  });

  it("starts anew after a stop of a request whose caller left", async () => {
    await leave(1);
    gemini.door.stop();
    gemini.pace = "answer";
    expect(await chat("Hello")).toBe("answer 2");
  });

  it("answers every caller when it closes while one runs and one waits", async () => {
    const first = failureOf(gemini.client.chat.completions.create(hello));
    await runs(0);
    const second = failureOf(
      gemini.client.chat.completions.create({
        messages: [{ content: "Second", role: "user" }],
        model,
      }),
    );
    await runs(1);
    await gemini.door.close();
    expect([(await first).status, (await second).status]).toEqual([422, 422]);
    expect(gemini.messages).toHaveLength(1);
  });
});
