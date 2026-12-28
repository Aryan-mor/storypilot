import type { ApiError } from "../api-error";
import type { SseEvent } from "../sse";
import { toWireJson } from "../wire";
import type { Reply } from "./ask-gemini";
import { now } from "./conversations";

export interface ResponseHead {
  conversationId: string;
  id: string;
  instructions: string | null;
  model: string;
  previousId: string | null;
}

const event = (type: string, sequence: number, fields: object): SseEvent => ({
  data: toWireJson({ type, sequenceNumber: sequence, ...fields }),
  event: type,
});

/** A response of the Responses API, and the events that a stream of it has. */
export const responseReply =
  ({ conversationId, id, instructions, model, previousId }: ResponseHead) =>
  (answer: string): Reply => {
    const createdAt = now();
    const responseOf = (status: "completed" | "in_progress", output: object[]): object => ({
      conversation: { id: conversationId },
      createdAt,
      error: null,
      id,
      incompleteDetails: null,
      instructions,
      metadata: {},
      model,
      object: "response",
      output,
      parallelToolCalls: false,
      previousResponseId: previousId,
      status,
      toolChoice: "auto",
      tools: [],
    });
    const messageId = `msg_${id.replace("resp_", "")}`;
    const messageOf = (status: "completed" | "in_progress", content: object[]): object => ({
      content,
      id: messageId,
      role: "assistant",
      status,
      type: "message",
    });
    const partOf = (text: string): object => ({ annotations: [], text, type: "output_text" });

    const message = messageOf("completed", [partOf(answer)]);
    const body = responseOf("completed", [message]);
    const inMessage = { contentIndex: 0, itemId: messageId, outputIndex: 0 };
    const events: [string, object][] = [
      ["response.created", { response: responseOf("in_progress", []) }],
      ["response.in_progress", { response: responseOf("in_progress", []) }],
      ["response.output_item.added", { item: messageOf("in_progress", []), outputIndex: 0 }],
      ["response.content_part.added", { ...inMessage, part: partOf("") }],
      ["response.output_text.delta", { ...inMessage, delta: answer, logprobs: [] }],
      ["response.output_text.done", { ...inMessage, logprobs: [], text: answer }],
      ["response.content_part.done", { ...inMessage, part: partOf(answer) }],
      ["response.output_item.done", { item: message, outputIndex: 0 }],
      ["response.completed", { response: body }],
    ];
    return { body, events: events.map(([type, fields], index) => event(type, index, fields)) };
  };

export const responseErrorEvent = (error: ApiError): SseEvent =>
  event("error", 0, { code: error.code, message: error.message, param: null });
