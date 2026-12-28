import type { Conversation, ConversationBook } from "./conversations";
import { historyKey, type Turn } from "./turns";

/** Where messages go: the conversation, the key of what it has, and what is still to send. */
export interface Destination {
  base: string | null;
  conversation: Conversation;
  turns: readonly Turn[];
}

/**
 * The chat that ends exactly where the last message starts. Without one, a new chat that gets all
 * messages. Nothing is guessed from what a message is about.
 */
export const findChat = (book: ConversationBook, turns: readonly Turn[]): Destination => {
  const before = turns.slice(0, -1);
  if (before.length > 0) {
    const key = historyKey("", before);
    const known = book.findByHistory(key);
    if (known?.chat) {
      return { base: key, conversation: known, turns: turns.slice(-1) };
    }
  }
  return { base: "", conversation: book.create(), turns };
};
