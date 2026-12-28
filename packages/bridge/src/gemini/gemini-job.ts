import type { GeminiChatPath } from "@packages/protocol/chat";
import type { ChatStep } from "@packages/protocol/chat-steps";
import type { JobReport } from "@packages/protocol/jobs";
import { MAX_ANSWER_LENGTH, MAX_CHAT_PROMPT_LENGTH } from "@packages/protocol/limits";
import type { ChromeJobs } from "../extension-link/chrome-jobs";
import { toProblem, type Problem } from "../problem";

const INTERRUPTED =
  "The connection to Chrome was lost. Look in Gemini before you try again, because the answer may be there. If this happens every time, reload the StoryPilot extension.";

export interface GeminiMessage {
  /** Without it, the message starts a new chat. */
  chat: GeminiChatPath | undefined;
  prompt: string;
}

export interface GeminiHooks {
  /** The code block of the answer. */
  onAnswer: (answer: string) => void;
  onFailed: (problem: string, isWarning?: boolean) => void;
  /** Runs with the chat that Gemini really used. */
  onOpened: (path: GeminiChatPath) => void;
  onStep: (step: ChatStep) => void;
}

/**
 * Sends one message to Gemini through the Chrome extension. The Chrome job ends as soon as the
 * answer or a failure arrived, before the hook runs. Never runs a hook before it returns.
 */
export const startGeminiJob = (
  chrome: ChromeJobs,
  { chat, prompt }: GeminiMessage,
  hooks: GeminiHooks,
): Problem | { ok: true; step: ChatStep; stop: () => void } => {
  if (prompt.length > MAX_CHAT_PROMPT_LENGTH) {
    return { ok: false, problem: "This is too long for one message to Gemini. Shorten it." };
  }
  let answer = "";
  let end = (): void => undefined;

  const fail = (problem: string, isWarning = false): void => {
    end();
    hooks.onFailed(problem, isWarning);
  };

  const addPart = (text: string, isLast: boolean): void => {
    answer += text;
    if (answer.length > MAX_ANSWER_LENGTH) {
      throw new Error("The answer is longer than allowed.");
    }
    if (isLast) {
      end();
      hooks.onAnswer(answer);
    }
  };

  const receive = (report: JobReport): void => {
    switch (report.type) {
      case "chatAnswerPart": {
        addPart(report.text, report.isLast);
        return;
      }
      case "chatFailed": {
        fail(report.problem, report.isWarning);
        return;
      }
      case "chatOpened": {
        hooks.onOpened(report.path);
        return;
      }
      case "chatStep": {
        hooks.onStep(report.step);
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

  const started = chrome.start({
    onLost: () => {
      fail(INTERRUPTED);
    },
    onReport: receive,
  });
  if (!started.ok) {
    return started;
  }
  const { id, send } = started.job;
  end = started.job.end;
  try {
    send({ chat, id, prompt, type: "chatStart" });
  } catch (error) {
    // Nothing else can end this job, and it would block Chrome until the app restarts.
    end();
    return toProblem(error);
  }
  return {
    ok: true,
    step: "opening",
    stop: () => {
      send({ id, type: "chatStop" });
      end();
    },
  };
};
