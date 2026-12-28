import { z } from "zod";
import { geminiChatPathSchema } from "@packages/protocol/chat";
import { ApiError } from "../api-error";
import { parseBody } from "../http";
import type { Conversation, ConversationBook } from "./conversations";

const createSchema = z.object({
  items: z.array(z.unknown()).nullish(),
  metadata: z
    // eslint-disable-next-line @typescript-eslint/naming-convention -- the name in the API
    .object({ gemini_chat: geminiChatPathSchema.optional() })
    .nullish(),
});

const toBody = ({ chat, createdAt, id }: Conversation): object => ({
  createdAt,
  id,
  metadata: chat ? { geminiChat: chat } : {},
  object: "conversation",
});

/** `POST /v1/conversations`. With `metadata.gemini_chat` it takes over a chat. */
export const createConversation = (book: ConversationBook, body: string): object => {
  const { items, metadata } = parseBody(body, createSchema);
  if (items && items.length > 0) {
    const problem = "A conversation starts empty. Send its messages with /v1/responses.";
    throw new ApiError("unsupported_parameter", problem);
  }
  const chat = metadata?.gemini_chat ?? null;
  // What a taken over chat says is not known, so it never matches a history.
  const conversation = book.create({ chat, history: chat ? null : "" });
  book.save(conversation);
  return toBody(conversation);
};

export const readConversation = (book: ConversationBook, id: string): object => {
  const conversation = book.find(id);
  if (!conversation) {
    throw new ApiError("conversation_not_found", "There is no such conversation.");
  }
  return toBody(conversation);
};
