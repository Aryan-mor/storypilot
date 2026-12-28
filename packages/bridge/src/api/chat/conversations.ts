import { randomUUID } from "node:crypto";
import { z } from "zod";
import { geminiChatPathSchema } from "@packages/protocol/chat";

export const MAX_CONVERSATIONS = 1000;

/** Which Gemini chat a conversation is. No text of any message is kept. */
export const conversationSchema = z.object({
  chat: geminiChatPathSchema.nullable(),
  /** In seconds, as the OpenAI API counts. */
  createdAt: z.number(),
  /** The key of every message in the chat. Null for a chat that was taken over. */
  history: z.string().nullable(),
  id: z.string(),
  /** Oldest first. */
  responseIds: z.array(z.string()),
});
export type Conversation = z.infer<typeof conversationSchema>;

/** Where the host keeps the conversations, newest last. */
export interface ConversationStore {
  read: () => readonly Conversation[];
  write: (conversations: readonly Conversation[]) => void;
}

export const newId = (prefix: string): string => `${prefix}${randomUUID().replaceAll("-", "")}`;

export const now = (): number => Math.floor(Date.now() / 1000);

export interface ConversationBook {
  /** Keeps others from the chat while a message is on its way. Returns how to let go. */
  claim: (id: string) => () => void;
  /** Not saved until `save`. */
  create: (fields?: Partial<Conversation>) => Conversation;
  find: (id: string) => Conversation | undefined;
  /** The newest free chat whose messages are exactly these. */
  findByHistory: (history: string) => Conversation | undefined;
  findByResponse: (responseId: string) => Conversation | undefined;
  forget: (id: string) => void;
  isClaimed: (id: string) => boolean;
  save: (conversation: Conversation) => void;
}

export const createConversationBook = (store?: ConversationStore): ConversationBook => {
  let conversations = [...(store?.read() ?? [])];
  const claimed = new Set<string>();

  const keep = (next: Conversation[]): void => {
    conversations = next.slice(-MAX_CONVERSATIONS);
    try {
      store?.write(conversations);
    } catch {
      // Kept until the program closes. An answer must still reach its caller.
    }
  };

  const others = (id: string): Conversation[] =>
    conversations.filter((conversation) => conversation.id !== id);

  return {
    claim: (id) => {
      claimed.add(id);
      return () => {
        claimed.delete(id);
      };
    },
    create: (fields) => ({
      chat: null,
      createdAt: now(),
      history: "",
      id: newId("conv_"),
      responseIds: [],
      ...fields,
    }),
    find: (id) => conversations.find((conversation) => conversation.id === id),
    findByHistory: (history) =>
      conversations.findLast(
        (conversation) => conversation.history === history && !claimed.has(conversation.id),
      ),
    findByResponse: (responseId) =>
      conversations.find(({ responseIds }) => responseIds.includes(responseId)),
    forget: (id) => {
      keep(others(id));
    },
    isClaimed: (id) => claimed.has(id),
    save: (conversation) => {
      keep([...others(conversation.id), conversation]);
    },
  };
};
