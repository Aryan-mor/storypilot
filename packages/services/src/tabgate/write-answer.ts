import { checkAnswer } from "../answer-text";
import { TABGATE_CHAT_MODEL } from "./address";
import { tabgateHeaders } from "./headers";
import { onNewValue, stepName } from "./reporting";
import { runRequest } from "./run-request";
import { answerResultSchema, CHAT_STEPS, type TabgateChatStep } from "./schemas";
import type { TabgateConnection } from "./tabgate-http";

export interface TabgateAnswerJob {
  accounts?: readonly string[] | undefined;
  /** The path of the Gemini chat. A new chat when missing. */
  chat?: string | null | undefined;
  model?: string | undefined;
  prompt: string;
}

export interface TabgateAnswerHooks {
  /** The chat that Gemini used, which is a new one when the old one is gone. */
  onGeminiChat?: ((path: string) => void) | undefined;
  onStep?: ((step: TabgateChatStep) => void) | undefined;
  retryMs?: number | undefined;
  signal: AbortSignal;
}

/** Has Gemini answer one message through tabgate. */
export const writeTabgateAnswer = async (
  connection: TabgateConnection,
  { accounts, chat, model = TABGATE_CHAT_MODEL, prompt }: TabgateAnswerJob,
  { onGeminiChat, onStep, retryMs, signal }: TabgateAnswerHooks,
): Promise<string> => {
  const step = onNewValue(onStep);
  const opened = onNewValue(onGeminiChat);
  const { choices } = await runRequest(
    connection,
    {
      body: JSON.stringify({ messages: [{ content: prompt, role: "user" }], model }),
      // Always named, so that tabgate does not choose a chat by the history.
      headers: tabgateHeaders({ accounts, chat: chat ?? "new" }),
      path: "/v1/chat/completions",
      result: answerResultSchema,
    },
    {
      onView: (view) => {
        opened(view.geminiChat);
        step(stepName(CHAT_STEPS, view.step));
      },
      retryMs,
      signal,
    },
  );
  return checkAnswer(choices[0].message.content);
};
