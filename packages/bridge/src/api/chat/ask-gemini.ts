import type { GeminiChatPath } from "@packages/protocol/chat";
import type { ChatStep } from "@packages/protocol/chat-steps";
import { MAX_CHAT_PROMPT_LENGTH } from "@packages/protocol/limits";
import type { JobDoor, RefusalReason } from "../../extension-link/chrome-jobs";
import { startGeminiJob } from "../../gemini/gemini-job";
import { ApiError, toApiError, type ApiErrorCode } from "../api-error";
import type { SseEvent } from "../sse";
import type { Conversation, ConversationBook } from "./conversations";
import { historyKey } from "./turns";

/** The answer as both kinds of request get it. */
export interface Reply {
  body: unknown;
  events: readonly SseEvent[];
}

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

export type Outcome = { error: ApiError; ok: false } | { ok: true; reply: Reply };

export interface Run {
  /** Only while the message was not typed yet. */
  cancel: () => void;
  /** Whether Gemini may have the message, so that it must not be sent again. */
  isSent: () => boolean;
  /** Never rejects, because nobody may be waiting for it. */
  outcome: Promise<Outcome>;
}

const REFUSALS = {
  busy: "line_full",
  lineFull: "line_full",
  offline: "extension_offline",
  warning: "site_warning",
} as const satisfies Record<RefusalReason, ApiErrorCode>;

const codeOf = (isWarning: boolean, reason: RefusalReason | undefined): ApiErrorCode => {
  if (reason) {
    return REFUSALS[reason];
  }
  return isWarning ? "site_warning" : "page_failed";
};

/** Starts the job. Throws when nothing started. */
export const askGemini = (
  jobs: JobDoor,
  book: ConversationBook,
  { chat, conversation, history, prompt, reply, responseId }: Question,
): Run => {
  if (prompt.length > MAX_CHAT_PROMPT_LENGTH) {
    const limit = `A message to Gemini can have at most ${MAX_CHAT_PROMPT_LENGTH} characters.`;
    throw new ApiError("context_length_exceeded", limit);
  }
  const release = book.claim(conversation.id);
  const { promise: outcome, resolve } = Promise.withResolvers<Outcome>();
  let opened = chat ?? null;
  let step: ChatStep | "inLine" = "inLine";
  let stop = (): void => undefined;

  const settle = (result: Outcome): void => {
    release();
    resolve(result);
  };
  const fail = (code: ApiErrorCode, message: string): void => {
    settle({ error: new ApiError(code, message), ok: false });
  };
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
        // A hook that throws would close the connection to the extension.
        try {
          keep(answer);
          settle({ ok: true, reply: reply(answer) });
        } catch (error) {
          settle({ error: toApiError(error), ok: false });
        }
      },
      onFailed: (problem, isWarning = false, reason) => {
        if (isSent()) {
          keepFailed();
        }
        fail(codeOf(isWarning, reason), problem);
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
      },
    },
  );
  if (!started.ok) {
    release();
    const reason = "reason" in started ? started.reason : undefined;
    throw new ApiError(codeOf(false, reason), started.problem);
  }
  stop = started.stop;
  step = started.step;

  return {
    cancel: () => {
      stop();
      fail("server_error", "The request was cancelled.");
    },
    isSent,
    outcome,
  };
};
