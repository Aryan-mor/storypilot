import { z } from "zod";
import type { JobDoor } from "../../extension-link/chrome-jobs";
import { parseBody } from "../http";
import type { Plan, Reply } from "../run";
import { now, toWireJson } from "../wire";
import { askGemini } from "./ask-gemini";
import { newId, type ConversationBook } from "./conversations";
import { findChat } from "./find-chat";
import { checkLastTurn, checkSupported } from "./request-parts";
import { composePrompt, contentSchema, historyKey, roleSchema } from "./turns";

const requestSchema = z.object({
  functions: z.array(z.unknown()).nullish(),
  messages: z
    .array(
      z
        .object({ content: contentSchema, role: roleSchema })
        .transform(({ content, role }) => ({ role, text: content })),
    )
    .min(1),
  model: z.string(),
  n: z.number().nullish(),
  // eslint-disable-next-line @typescript-eslint/naming-convention -- the field name of OpenAI
  response_format: z.object({ type: z.string() }).nullish(),
  stream: z.boolean().nullish(),
  tools: z.array(z.unknown()).nullish(),
});

const replyFor =
  (model: string) =>
  (answer: string): Reply => {
    const common = { created: now(), id: newId("chatcmpl-"), model };
    const message = { content: answer, refusal: null, role: "assistant" };
    const chunk = (delta: object, finishReason: "stop" | null): { data: string } => ({
      data: toWireJson({
        ...common,
        choices: [{ delta, finishReason, index: 0, logprobs: null }],
        object: "chat.completion.chunk",
      }),
    });
    return {
      body: {
        ...common,
        choices: [{ finishReason: "stop", index: 0, logprobs: null, message }],
        object: "chat.completion",
      },
      events: [
        chunk({ content: answer, role: "assistant" }, null),
        chunk({}, "stop"),
        { data: "[DONE]" },
      ],
    };
  };

/** `POST /v1/chat/completions`, where the whole history comes each time. */
export const planChatCompletion = (jobs: JobDoor, book: ConversationBook, body: string): Plan => {
  const request = parseBody(body, requestSchema);
  const { messages, model } = request;
  checkSupported({
    format: request.response_format?.type,
    model,
    n: request.n,
    tools: request.tools ?? request.functions,
  });
  checkLastTurn(messages);

  return {
    streamError: request.stream
      ? (error) => ({ data: JSON.stringify({ error: error.body }) })
      : undefined,
    start: (onProgress) => {
      const { base, conversation, turns } = findChat(book, messages);
      const question = {
        chat: conversation.chat ?? undefined,
        conversation,
        history: base === null ? null : historyKey(base, turns),
        prompt: composePrompt(turns),
        reply: replyFor(model),
      };
      return askGemini(jobs, book, question, onProgress);
    },
  };
};
