import { randomUUID } from "node:crypto";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { onlyProblem, toProblem, type Problem } from "../problem";
import type { ChatHooks, ChatSource, ChatTarget, ChatTurn } from "./chat-source";
import type { ChatStep } from "./chat-steps";

export type ChatState =
  | { episodeId: EpisodeId; isWarning: boolean; problem: string; state: "failed" }
  | { episodeId: EpisodeId; state: "done" }
  | { state: "idle" }
  | {
      episodeId: EpisodeId;
      isChecking: boolean;
      state: "working";
      /** `inLine` until the service says what it does. */
      step: ChatStep | "inLine";
      subject: ChatSubject;
    };

/** What is being written. */
export type ChatSubject = "movements" | "script" | "text";

export interface ChatMessage {
  /** Put before the problem when this message fails, to say what is there despite it. */
  failurePrefix?: string;
  /** This message checks what the one before it brought. */
  isCheck?: boolean;
  /**
   * Runs with the code block of the answer. A message that it returns is sent right away, as part of
   * the same work. What it throws is shown to the user.
   */
  onAnswer: (answer: string) => ChatMessage | undefined;
  /**
   * Explains everything itself, because the chat can be a new one. A message that relies on the chat
   * must drop its answer when the chat changed.
   */
  prompt: string;
  /** A script unless said otherwise. */
  subject?: ChatSubject;
  target: ChatTarget;
}

interface ChatWriterOptions {
  onChange: (state: ChatState) => void;
  /** Read when the user's message starts. What follows it goes to the same source. */
  source: () => ChatSource;
}

export interface ChatWriter {
  /** Gemini warned and still holds it, whoever writes meanwhile. */
  isWarned: () => boolean;
  send: (message: ChatMessage) => Problem | { ok: true };
  state: () => ChatState;
  stop: () => void;
  /** Gemini no longer holds its warning, so it may write again. */
  warningGone: () => void;
}

interface Job {
  id: string;
  message: ChatMessage;
  previous: readonly ChatTurn[];
  source: ChatSource;
  stop: () => void;
}

const BUSY = "StoryPilot is already writing. Wait, or stop it.";
export const WARNED = "Gemini showed a warning. Look at it first, then lift it in tabgate.";

/** Sends one message at a time. It never sends one again by itself. */
export const createChatWriter = ({ onChange, source }: ChatWriterOptions): ChatWriter => {
  let state: ChatState = { state: "idle" };
  let warned: string | undefined;
  let job: Job | undefined;

  const show = (next: ChatState): void => {
    state = next;
    onChange(next);
  };

  const showFailure = (
    { failurePrefix = "", target }: ChatMessage,
    problem: string,
    isWarning = false,
  ): void => {
    const { episodeId } = target;
    const shown = `${failurePrefix}${problem}`;
    if (isWarning) {
      warned = shown;
    }
    show({ episodeId, isWarning, problem: shown, state: "failed" });
  };

  const fail = (id: string, problem: string, isWarning = false): void => {
    if (job?.id !== id) {
      return;
    }
    const { message } = job;
    job = undefined;
    showFailure(message, problem, isWarning);
  };

  const showWorking = (
    { isCheck = false, subject = "script", target }: ChatMessage,
    step: ChatStep | "inLine",
  ): void => {
    show({ episodeId: target.episodeId, isChecking: isCheck, state: "working", step, subject });
  };

  const finish = (id: string, answer: string): void => {
    if (job?.id !== id) {
      return;
    }
    const { message, previous, source: used } = job;
    try {
      const next = message.onAnswer(answer);
      job = undefined;
      if (!next) {
        show({ episodeId: message.target.episodeId, state: "done" });
        return;
      }
      const sent = begin(next, used, [...previous, { answer, prompt: message.prompt }]);
      if (!sent.ok) {
        showFailure(next, sent.problem);
      }
    } catch (error) {
      // Not `fail`: the job can be gone already, when what follows could not start.
      job = undefined;
      showFailure(message, toProblem(error).problem);
    }
  };

  const hooksFor = (id: string): ChatHooks => ({
    onAnswer: (answer) => {
      finish(id, answer);
    },
    onFailed: (problem, isWarning) => {
      fail(id, problem, isWarning);
    },
    onStep: (step) => {
      if (job?.id === id) {
        showWorking(job.message, step);
      }
    },
  });

  const begin = (
    message: ChatMessage,
    used: ChatSource,
    previous: readonly ChatTurn[],
  ): Problem | { ok: true } => {
    const id = randomUUID();
    const { prompt, target } = message;
    const started = used.start({ previous, prompt, target }, hooksFor(id));
    if (!started.ok) {
      return onlyProblem(started);
    }
    job = { id, message, previous, source: used, stop: started.stop };
    showWorking(message, started.step);
    return { ok: true };
  };

  return {
    isWarned: () => warned !== undefined,
    send: (message) => {
      const used = source();
      if (used.usesTabgate && warned !== undefined) {
        // Shown again, with its button, because other work may have replaced it.
        if (!job) {
          const { episodeId } = message.target;
          show({ episodeId, isWarning: true, problem: warned, state: "failed" });
        }
        return { ok: false, problem: WARNED };
      }
      if (job) {
        return { ok: false, problem: BUSY };
      }
      return begin(message, used, []);
    },
    state: () => state,
    stop: () => {
      if (!job) {
        return;
      }
      const { stop } = job;
      job = undefined;
      stop();
      show({ state: "idle" });
    },
    warningGone: () => {
      warned = undefined;
      if (state.state === "failed" && state.isWarning) {
        show({ state: "idle" });
      }
    },
  };
};
