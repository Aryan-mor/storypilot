import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Service } from "./settings";
import { writeAnswer } from "./write-answer";

const ID = "3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41";
const OPENROUTER: Service = { id: ID, name: "Mine", secret: "key", type: "openrouter" };
const CUSTOM: Service = {
  baseUrl: "http://localhost:1234/v1",
  id: ID,
  name: "Local",
  secret: "",
  type: "custom",
};
const JOB = { previous: [{ answer: "First", prompt: "Write" }], prompt: "Check" };

const stream = (content: string, finishReason = "stop"): Response => {
  const chunk = {
    // eslint-disable-next-line @typescript-eslint/naming-convention -- the field name of OpenAI
    choices: [{ delta: { content }, finish_reason: finishReason, index: 0 }],
    created: 0,
    id: "1",
    model: "model",
  };
  return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, {
    headers: { "content-type": "text/event-stream" },
  });
};

const fetchMock = vi.fn<typeof fetch>();
const write = (service: Service) =>
  writeAnswer(service, "model", JOB, new AbortController().signal);

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("writeAnswer", () => {
  it.each([
    [OPENROUTER, "https://openrouter.ai/api/v1/chat/completions"],
    [CUSTOM, "http://localhost:1234/v1/chat/completions"],
  ])("sends what came before to the chat address", async (service, address) => {
    fetchMock.mockResolvedValue(stream("Better"));
    expect(await write(service)).toBe("Better");
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(address);
    expect(typeof init?.body === "string" ? init.body : "").toContain(
      '"messages":[{"role":"user","content":"Write"},{"role":"assistant","content":"First"},{"role":"user","content":"Check"}]',
    );
  });

  it("passes on the real error, and asks only once", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ error: { message: "Wrong key" } }, { status: 401 }),
    );
    await expect(write(OPENROUTER)).rejects.toThrow("Wrong key");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not take an answer that was cut off", async () => {
    fetchMock.mockResolvedValue(stream("Half", "length"));
    await expect(write(OPENROUTER)).rejects.toThrow("cut off");
  });
});
