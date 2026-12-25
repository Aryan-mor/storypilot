import type { JobReport } from "@packages/protocol/jobs";
import { MAX_ANSWER_LENGTH, MAX_CHAT_PROMPT_LENGTH } from "@packages/protocol/limits";
import type { ChromeJobs } from "../extension-link/chrome-jobs";
import { toProblem } from "../problem";
import type { ChatSource } from "./chat-source";

const INTERRUPTED =
  "The connection to Chrome was lost. Look in Gemini before you try again, because the answer may be there. If this happens every time, reload the StoryPilot extension.";

/**
 * Has Gemini answer in its chat, through the Chrome extension. The Chrome job ends as soon as the
 * answer or a failure arrived, before the hook runs.
 */
export const createGeminiSource = (chrome: ChromeJobs): ChatSource => ({
  start: ({ prompt, target }, hooks) => {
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
          target.onOpened(report.path);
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
      send({ chat: target.chat ?? undefined, id, prompt, type: "chatStart" });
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
  },
});
