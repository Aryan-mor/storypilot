import { z } from "zod";
import type { JobDoor } from "../../extension-link/chrome-jobs";
import { ApiError } from "../api-error";
import { parseBody } from "../http";
import type { Plan } from "../run";
import { askGemini } from "./ask-gemini";
import { newId, type Conversation, type ConversationBook } from "./conversations";
import { findChat, type Destination } from "./find-chat";
import { checkLastTurn, checkSupported } from "./request-parts";
import { responseErrorEvent, responseReply } from "./response-events";
import { composePrompt, contentSchema, historyKey, roleSchema, type Turn } from "./turns";

const referenceSchema = z.object({ id: z.string(), type: z.literal("item_reference") });
const messageSchema = z
  .object({ content: contentSchema, role: roleSchema, type: z.literal("message").optional() })
  .transform(({ content, role }) => ({ role, text: content, type: "message" as const }));

const requestSchema = z.object({
  conversation: z.union([z.string(), z.object({ id: z.string() })]).nullish(),
  input: z.union([z.string(), z.array(z.union([referenceSchema, messageSchema]))]),
  instructions: z.string().nullish(),
  model: z.string(),
  // eslint-disable-next-line @typescript-eslint/naming-convention -- the field name of OpenAI
  previous_response_id: z.string().nullish(),
  stream: z.boolean().nullish(),
  text: z.object({ format: z.object({ type: z.string() }).nullish() }).nullish(),
  tools: z.array(z.unknown()).nullish(),
});
type Request = z.output<typeof requestSchema>;

interface Input {
  /** The answer that the input names instead of repeating it, as the AI SDK does. */
  referred: string | undefined;
  /** What is new: everything after the last answer that was named. */
  turns: readonly Turn[];
}

const readInput = (input: Request["input"]): Input => {
  if (typeof input === "string") {
    return { referred: undefined, turns: [{ role: "user", text: input }] };
  }
  const last = input.findLastIndex((item) => item.type === "item_reference");
  const reference = input[last];
  return {
    // A message and its response share the end of their ids.
    referred:
      reference?.type === "item_reference" ? reference.id.replace(/^msg_/, "resp_") : undefined,
    turns: input.slice(last + 1).filter((item) => item.type === "message"),
  };
};

/** The conversation that the request names, checked that a message can be added to it now. */
const continued = (
  book: ConversationBook,
  conversationId: string | undefined,
  previousId: string | undefined,
): Conversation | undefined => {
  if (conversationId === undefined && previousId === undefined) {
    return undefined;
  }
  const conversation =
    conversationId === undefined
      ? book.findByResponse(previousId ?? "")
      : book.find(conversationId);
  if (!conversation) {
    throw new ApiError("conversation_not_found", "There is no such conversation or response.");
  }
  if (book.isClaimed(conversation.id)) {
    throw new ApiError("conversation_busy", "An earlier message is still being answered.");
  }
  if (previousId !== undefined && conversation.responseIds.at(-1) !== previousId) {
    const problem = "The chat went on after this response, and a Gemini chat cannot branch.";
    throw new ApiError("conversation_moved_on", problem);
  }
  return conversation;
};

/** `POST /v1/responses`, where only the new input comes. */
export const planResponse = (jobs: JobDoor, book: ConversationBook, body: string): Plan => {
  const request = parseBody(body, requestSchema);
  const { model } = request;
  checkSupported({ format: request.text?.format?.type, model, tools: request.tools });
  const conversationId =
    typeof request.conversation === "string" ? request.conversation : request.conversation?.id;
  if (conversationId !== undefined && request.previous_response_id) {
    throw new ApiError("invalid_request", "Give conversation or previous_response_id, not both.");
  }
  const { referred, turns: input } = readInput(request.input);
  checkLastTurn(input);
  const previousId =
    conversationId === undefined ? (request.previous_response_id ?? referred) : undefined;
  const instructions = request.instructions ?? null;

  const destination = (): Destination => {
    const conversation = continued(book, conversationId, previousId);
    return conversation
      ? { base: conversation.history, conversation, turns: input }
      : findChat(book, input);
  };

  return {
    streamError: request.stream ? responseErrorEvent : undefined,
    start: (onProgress) => {
      const { base, conversation, turns } = destination();
      const id = newId("resp_");
      const prompt = composePrompt(turns);
      const question = {
        chat: conversation.chat ?? undefined,
        conversation,
        history: base === null ? null : historyKey(base, turns),
        // Not part of the history: the instructions go along only when they are given.
        prompt: instructions ? `${instructions}\n\n${prompt}` : prompt,
        reply: responseReply({
          conversationId: conversation.id,
          id,
          instructions,
          model,
          previousId: previousId ?? null,
        }),
        responseId: id,
      };
      return askGemini(jobs, book, question, onProgress);
    },
  };
};
