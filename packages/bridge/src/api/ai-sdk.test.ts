import { createOpenAI } from "@ai-sdk/openai";
import { generateText, streamText, type LanguageModel, type ModelMessage } from "ai";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startFakeExtension, TOKEN, type FakeExtension } from "./fake-extension";

let gemini: FakeExtension;

beforeEach(async () => {
  gemini = await startFakeExtension();
});

afterEach(() => gemini.door.close());

const provider = () => createOpenAI({ apiKey: TOKEN, baseURL: gemini.url });

const MODELS: [string, () => LanguageModel][] = [
  ["responses", () => provider().responses("gemini-web")],
  ["chat completions", () => provider().chat("gemini-web")],
];

describe.each(MODELS)("the AI SDK with %s", (_name, model) => {
  const followUp = async (isStream: boolean): Promise<void> => {
    const messages: ModelMessage[] = [{ content: "Hello", role: "user" }];
    for (const next of ["And then?", undefined]) {
      const options = { instructions: "Be short", messages, model: model() };
      const result = isStream ? streamText(options) : await generateText(options);
      messages.push(...(await result.responseMessages));
      if (next) {
        messages.push({ content: next, role: "user" });
      }
    }
    expect(messages.at(-1)).toMatchObject({ content: [{ text: "answer 2" }] });
    expect(gemini.messages.map(({ chat, prompt }) => [chat, prompt])).toEqual([
      [undefined, "System: Be short\n\nUser: Hello"],
      ["/app/chat1", "And then?"],
    ]);
  };

  it("goes on in the same chat", () => followUp(false));

  it("goes on in the same chat when it streams", () => followUp(true));
});
