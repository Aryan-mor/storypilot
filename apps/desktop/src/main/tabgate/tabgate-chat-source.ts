import type { ChatSource, ChatTask } from "@packages/core/chat/chat-source";
import type { ChatStep } from "@packages/core/chat/chat-steps";
import { readCodeBlock } from "@packages/core/chat/read-code-block";
import { runAbortable, unlessAborted } from "@packages/core/run-abortable";
import { geminiChatPathSchema } from "@packages/db/stories/google-paths";
import { writeTabgateAnswer } from "@packages/services/tabgate/write-answer";
import { jobError, NOT_CONNECTED, proveTabgate, type TabgateSourceTools } from "./tabgate-job";
import type { TabgateSettings } from "./tabgate-store";

interface Writing {
  onStep: (step: ChatStep) => void;
  settings: TabgateSettings;
  signal: AbortSignal;
  task: ChatTask;
}

const write = async (
  { accounts, retryMs }: TabgateSourceTools,
  { onStep, settings, signal, task: { prompt, target } }: Writing,
): Promise<string> => {
  const onGeminiChat = (path: string): void => {
    const parsed = geminiChatPathSchema.safeParse(path);
    if (parsed.success) {
      target.onOpened(parsed.data);
    }
  };
  const connection = await proveTabgate(settings);
  const answer = await writeTabgateAnswer(
    connection,
    { accounts: accounts(), chat: target.chat, model: settings.chatModel, prompt },
    { onGeminiChat, onStep, retryMs, signal },
  );
  return readCodeBlock(answer);
};

/** Has Gemini answer in the story's chat, through tabgate. */
export const createTabgateChatSource = (tools: TabgateSourceTools): ChatSource => ({
  usesTabgate: true,
  start: (task, hooks) => {
    const settings = tools.connection();
    if (!settings) {
      return { ok: false, problem: NOT_CONNECTED };
    }
    const work = (stopped: AbortSignal): Promise<string> =>
      tools.jobs.run(stopped, async (signal) => {
        const onStep = unlessAborted(signal, hooks.onStep);
        try {
          return await write(tools, { onStep, settings, signal, task });
        } catch (error) {
          throw jobError(error);
        }
      });
    return { ok: true, step: "inLine", stop: runAbortable(work, hooks.onAnswer, hooks.onFailed) };
  },
});
