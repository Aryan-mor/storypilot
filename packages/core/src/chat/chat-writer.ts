import type { StoryId } from "@packages/db/stories/story-id";
import type { GeminiChatPath } from "@packages/protocol/chat";
import type { ChatStep } from "@packages/protocol/chat-steps";
import type { JobReport } from "@packages/protocol/jobs";
import { MAX_ANSWER_LENGTH, MAX_CHAT_PROMPT_LENGTH } from "@packages/protocol/limits";
import type { ChromeJob, ChromeJobs } from "../extension-link/chrome-jobs";
import { toProblem, type Problem } from "../problem";

export type ChatState =
  | { isWarning: boolean; problem: string; state: "failed"; storyId: StoryId }
  | { state: "done"; storyId: StoryId }
  | { state: "idle" }
  | { state: "working"; step: ChatStep; storyId: StoryId };

/** The chat in Gemini that a message goes to. */
export interface ChatTarget {
  /** Empty when the story has no chat yet. */
  chat: GeminiChatPath | null;
  /** Runs with the chat that Gemini really used, which is a new one when the old one is gone. */
  onOpened: (path: GeminiChatPath) => void;
  storyId: StoryId;
}

interface ChatMessage {
  /** Runs with the code block of the answer. What it throws is shown to the user. */
  onAnswer: (answer: string) => void;
  /** Explains everything itself, because the chat can be a new one. */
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

  const fail = ({ message }: Job, problem: string, isWarning = false): void => {
    end();
    show({ isWarning, problem, state: "failed", storyId: message.target.storyId });
  };

  const finish = (finished: Job): void => {
    const { onAnswer, target } = finished.message;
    try {
      onAnswer(finished.answer);
      end();
      show({ state: "done", storyId: target.storyId });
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
        const { storyId } = current.message.target;
        show({ state: "working", step: report.step, storyId });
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

  return {
    clear: () => {
      if (!job) {
        show({ state: "idle" });
      }
    },
    send: (message) => {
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
      const { id, send } = started.job;
      job = { answer: "", chrome: started.job, message };
      show({ state: "working", step: "opening", storyId: target.storyId });
      send({ chat: target.chat ?? undefined, id, prompt, type: "chatStart" });
      return { ok: true };
    },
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
