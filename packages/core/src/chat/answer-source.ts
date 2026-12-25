import { runAbortable } from "../run-abortable";
import type { ChatSource, ChatTask } from "./chat-source";
import { readCodeBlock } from "./read-code-block";

/** A source for anything that answers one request with one whole text. Stop aborts the signal. */
export const createAnswerSource = (
  write: (task: ChatTask, signal: AbortSignal) => Promise<string>,
): ChatSource => ({
  start: (task, hooks) => ({
    ok: true,
    step: "answering",
    stop: runAbortable(
      async (signal) => readCodeBlock(await write(task, signal)),
      hooks.onAnswer,
      hooks.onFailed,
    ),
  }),
});
