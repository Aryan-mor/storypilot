import { randomUUID } from "node:crypto";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { ChatStep } from "@packages/protocol/chat-steps";
import { onlyProblem, toProblem, type Problem } from "../problem";
import type { ChatHooks, ChatSource, ChatTarget, ChatTurn } from "./chat-source";

export type ChatState =
  /** Without an episode, for a warning from before the app was started. */
  | { episodeId: EpisodeId | null; isWarning: boolean; problem: string; state: "failed" }
  | { episodeId: EpisodeId; state: "done" }
  | { state: "idle" }
  | {
      episodeId: EpisodeId;
      isChecking: boolean;
      state: "working";
      /** `inLine` while a request of another program still runs in Chrome. */
      step: ChatStep | "inLine";
      subject: ChatSubject;
    };

/** What is being written. */
export type ChatSubject = "script" | "text";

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
  /** The user looked at Gemini after its warning. */
  onWarningSeen?: (() => void) | undefined;
  /** Read when the user's message starts. What follows it goes to the same source. */
  source: () => ChatSource;
  /** A warning from Gemini that was not looked at before the app closed. */
  warning?: string | undefined;
}

export interface ChatWriter {
  /** Forgets the last result, also a warning from Gemini, so the next message may start. */
  clear: () => void;
  send: (message: ChatMessage) => Problem | { ok: true };
  state: () => ChatState;
  stop: () => void;
}

interface Job {
  id: string;
  message: ChatMessage;
  previous: readonly ChatTurn[];
  source: ChatSource;
  stop: () => void;
}

const BUSY = "StoryPilot is already writing. Wait, or stop it.";

/** Sends one message at a time. It never sends one again by itself. */
export const createChatWriter = ({
  onChange,
  onWarningSeen,
  source,
  warning,
}: ChatWriterOptions): ChatWriter => {
  let state: ChatState = warning
    ? { episodeId: null, isWarning: true, problem: warning, state: "failed" }
    : { state: "idle" };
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
    show({ episodeId, isWarning, problem: `${failurePrefix}${problem}`, state: "failed" });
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
    clear: () => {
      if (job) {
        return;
      }
      if (state.state === "failed" && state.isWarning) {
        onWarningSeen?.();
      }
      show({ state: "idle" });
    },
    send: (message) => {
      if (state.state === "failed" && state.isWarning) {
        const problem = "Gemini showed a warning. Look at it in Gemini first, then continue here.";
        return { ok: false, problem };
      }
      if (job) {
        return { ok: false, problem: BUSY };
      }
      return begin(message, source(), []);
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
  };
};
