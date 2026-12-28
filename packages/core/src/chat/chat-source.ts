import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { GeminiChatPath } from "@packages/protocol/chat";
import type { ChatStep } from "@packages/protocol/chat-steps";
import type { Problem } from "../problem";

/** The chat in Gemini that a message goes to. */
export interface ChatTarget {
  /** Empty when the story has no chat yet. */
  chat: GeminiChatPath | null;
  episodeId: EpisodeId;
  /** Runs with the chat that Gemini really used, which is a new one when the old one is gone. */
  onOpened: (path: GeminiChatPath) => void;
}

export interface ChatTurn {
  answer: string;
  prompt: string;
}

/** What a source needs to answer one message. */
export interface ChatTask {
  /** The messages of this job that came before, oldest first, for a source that keeps no chat. */
  previous: readonly ChatTurn[];
  prompt: string;
  target: ChatTarget;
}

export interface ChatHooks {
  /** The code block of the answer. */
  onAnswer: (answer: string) => void;
  onFailed: (problem: string, isWarning?: boolean) => void;
  onStep: (step: ChatStep) => void;
}

/** Answers one message. */
export interface ChatSource {
  /** Never runs a hook before it returns. */
  start: (
    task: ChatTask,
    hooks: ChatHooks,
  ) => Problem | { ok: true; step: ChatStep | "inLine"; stop: () => void };
}
