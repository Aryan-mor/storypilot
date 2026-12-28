import type { GeminiChatPath } from "@packages/protocol/chat";
import type { ChatStep } from "@packages/protocol/chat-steps";
import { MAX_CHAT_PROMPT_LENGTH } from "@packages/protocol/limits";
import type { JobDoor } from "../../extension-link/chrome-jobs";
import { startGeminiJob } from "../../gemini/gemini-job";
import { ApiError } from "../api-error";
import { createOutcome, failureCode, refusalError, type Reply, type Run } from "../run";
import type { Conversation, ConversationBook } from "./conversations";
import { historyKey } from "./turns";

/** One message for Gemini and what happens with its answer. */
export interface Question {
  /** A new chat when empty. */
  chat: GeminiChatPath | undefined;
  conversation: Conversation;
  /** The key of the chat with this message in it. Null for a chat that was taken over. */
  history: string | null;
  prompt: string;
  reply: (answer: string) => Reply;
  /** Set when the answer can be named later as `previous_response_id`. */
  responseId?: string;
}

/** Starts the job. Throws when nothing started. */
export const askGemini = (
  jobs: JobDoor,
  book: ConversationBook,
  { chat, conversation, history, prompt, reply, responseId }: Question,
  onProgress: () => void,
): Run => {
  if (prompt.length > MAX_CHAT_PROMPT_LENGTH) {
    const limit = `A message to Gemini can have at most ${MAX_CHAT_PROMPT_LENGTH} characters.`;
    throw new ApiError("context_length_exceeded", limit);
  }
  const release = book.claim(conversation.id);
  const { fail, outcome, succeed } = createOutcome(release);
  let opened = chat ?? null;
  let step: ChatStep | "inLine" = "inLine";
  let stop = (): void => undefined;

  const isSent = (): boolean => step !== "inLine" && step !== "opening";

  /** The chat has a message that no answer is known for, so no history ends there now. */
  const keepFailed = (): void => {
    if (book.find(conversation.id)) {
      book.save({ ...conversation, chat: opened, history: null });
    }
  };

  const keep = (answer: string): void => {
    book.save({
      ...conversation,
      chat: opened,
      history: history === null ? null : historyKey(history, [{ role: "assistant", text: answer }]),
      responseIds: [...conversation.responseIds, ...(responseId ? [responseId] : [])],
    });
  };

  const started = startGeminiJob(
    jobs,
    { chat, prompt },
    {
      onAnswer: (answer) => {
        succeed(() => {
          keep(answer);
          return reply(answer);
        });
      },
      onFailed: (problem, isWarning = false, reason) => {
        if (isSent()) {
          keepFailed();
        }
        fail(failureCode(isWarning, reason), problem);
      },
      onOpened: (path) => {
        if (chat !== undefined && path !== chat) {
          // Gemini opened a new chat by itself, so its answer would not know the old one.
          stop();
          book.forget(conversation.id);
          fail("conversation_not_found", "The chat is gone in Gemini. Send the messages again.");
          return;
        }
        opened = path;
      },
      onStep: (next) => {
        step = next;
        onProgress();
      },
    },
  );
  if (!started.ok) {
    release();
    throw refusalError(started);
  }
  stop = started.stop;
  step = started.step;

  return {
    cancel: () => {
      stop();
      if (isSent()) {
        keepFailed();
      }
      fail("request_stopped", "The request was stopped.");
    },
    isSent,
    outcome,
    progress: () => ({ kind: "message", step }),
  };
};
