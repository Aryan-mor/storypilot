import { runAbortable, unlessAborted } from "../run-abortable";
import type { ChatSource, ChatTask } from "./chat-source";
import type { ChatStep } from "./chat-steps";
import { readCodeBlock } from "./read-code-block";

/**
 * A source for anything that answers one request with one whole text. Stop aborts the signal.
 * `onStep` is only for work that has waited for something first.
 */
export const createAnswerSource = (
  write: (task: ChatTask, signal: AbortSignal, onStep: (step: ChatStep) => void) => Promise<string>,
): ChatSource => ({
  usesTabgate: false,
  start: (task, hooks) => ({
    ok: true,
    step: "answering",
    stop: runAbortable(
      async (signal) =>
        readCodeBlock(await write(task, signal, unlessAborted(signal, hooks.onStep))),
      hooks.onAnswer,
      hooks.onFailed,
    ),
  }),
});
