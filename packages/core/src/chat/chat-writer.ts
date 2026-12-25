import type { EpisodeId } from "@packages/db/episodes/episode-id";
import type { GeminiChatPath } from "@packages/protocol/chat";
import type { ChatStep } from "@packages/protocol/chat-steps";
import type { JobReport } from "@packages/protocol/jobs";
import { MAX_ANSWER_LENGTH, MAX_CHAT_PROMPT_LENGTH } from "@packages/protocol/limits";
import type { ChromeJob, ChromeJobs } from "../extension-link/chrome-jobs";
import { toProblem, type Problem } from "../problem";

export type ChatState =
  | { episodeId: EpisodeId; isWarning: boolean; problem: string; state: "failed" }
  | { episodeId: EpisodeId; state: "done" }
  | { state: "idle" }
  | { episodeId: EpisodeId; isChecking: boolean; state: "working"; step: ChatStep };

/** The chat in Gemini that a message goes to. */
export interface ChatTarget {
  /** Empty when the story has no chat yet. */
  chat: GeminiChatPath | null;
  episodeId: EpisodeId;
  /** Runs with the chat that Gemini really used, which is a new one when the old one is gone. */
  onOpened: (path: GeminiChatPath) => void;
}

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
  target: ChatTarget;
}

interface ChatWriterOptions {
  chrome: ChromeJobs;
  onChange: (state: ChatState) => void;
}

export interface ChatWriter {
  /** Forgets the last result, also a warning from Gemini, so the next message may start. */
  clear: () => void;
  send: (message: ChatMessage) => Problem | { ok: true };
  state: () => ChatState;
  stop: () => void;
}

interface Job {
  answer: string;
  chrome: ChromeJob;
  message: ChatMessage;
}

const INTERRUPTED =
  "The connection to Chrome was lost. Look in Gemini before you try again, because the answer may be there. If this happens every time, reload the StoryPilot extension.";

/** Sends one message to Gemini at a time. It never sends one again by itself. */
export const createChatWriter = ({ chrome, onChange }: ChatWriterOptions): ChatWriter => {
  let state: ChatState = { state: "idle" };
  let job: Job | undefined;

  const show = (next: ChatState): void => {
    state = next;
    onChange(next);
  };

  const end = (): void => {
    job?.chrome.end();
    job = undefined;
  };

  const showFailure = (
    { failurePrefix = "", target }: ChatMessage,
    problem: string,
    isWarning = false,
  ): void => {
    const { episodeId } = target;
    show({ episodeId, isWarning, problem: `${failurePrefix}${problem}`, state: "failed" });
  };

  const fail = ({ message }: Job, problem: string, isWarning = false): void => {
    end();
    showFailure(message, problem, isWarning);
  };

  const showWorking = ({ isCheck = false, target }: ChatMessage, step: ChatStep): void => {
    show({ episodeId: target.episodeId, isChecking: isCheck, state: "working", step });
  };

  const finish = (finished: Job): void => {
    const { onAnswer, target } = finished.message;
    try {
      const next = onAnswer(finished.answer);
      end();
      if (!next) {
        show({ episodeId: target.episodeId, state: "done" });
        return;
      }
      const sent = send(next);
      if (!sent.ok) {
        showFailure(next, sent.problem);
      }
    } catch (error) {
      fail(finished, toProblem(error).problem);
    }
  };

  const receive = (current: Job, report: JobReport): void => {
    switch (report.type) {
      case "chatAnswerPart": {
        current.answer += report.text;
        if (current.answer.length > MAX_ANSWER_LENGTH) {
          throw new Error("The answer is longer than allowed.");
        }
        if (report.isLast) {
          finish(current);
        }
        return;
      }
      case "chatFailed": {
        fail(current, report.problem, report.isWarning);
        return;
      }
      case "chatOpened": {
        current.message.target.onOpened(report.path);
        return;
      }
      case "chatStep": {
        showWorking(current.message, report.step);
        return;
      }
      case "filePart":
      case "flowProjectOpened":
      case "pictureFailed":
      case "pictureFile":
      case "pictureStep": {
        throw new Error(`Unexpected report: ${report.type}`);
      }
    }
  };

  const send = (message: ChatMessage): Problem | { ok: true } => {
    if (state.state === "failed" && state.isWarning) {
      const problem = "Gemini showed a warning. Look at it in Gemini first, then continue here.";
      return { ok: false, problem };
    }
    if (message.prompt.length > MAX_CHAT_PROMPT_LENGTH) {
      return { ok: false, problem: "This is too long for one message to Gemini. Shorten it." };
    }
    const started = chrome.start({
      onLost: () => {
        if (job) {
          fail(job, INTERRUPTED);
        }
      },
      onReport: (report) => {
        if (job) {
          receive(job, report);
        }
      },
    });
    if (!started.ok) {
      return started;
    }
    const { prompt, target } = message;
    const { id } = started.job;
    job = { answer: "", chrome: started.job, message };
    showWorking(message, "opening");
    started.job.send({ chat: target.chat ?? undefined, id, prompt, type: "chatStart" });
    return { ok: true };
  };

  return {
    clear: () => {
      if (!job) {
        show({ state: "idle" });
      }
    },
    send,
    state: () => state,
    stop: () => {
      if (job) {
        const { id, send } = job.chrome;
        send({ id, type: "chatStop" });
        end();
        show({ state: "idle" });
      }
    },
  };
};
