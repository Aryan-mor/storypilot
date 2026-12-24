import type { ChatState } from "@packages/core/chat/chat-writer";

export type { ChatState } from "@packages/core/chat/chat-writer";

/** The message that Gemini is answering. */
export interface ChatApi {
  /** Forgets the last result, also a warning from Gemini. */
  clear: () => Promise<void>;
  /** Returns a function that stops listening. */
  onState: (onChange: (state: ChatState) => void) => () => void;
  read: () => Promise<ChatState>;
  stop: () => Promise<void>;
}
