import { streamText, type ModelMessage } from "ai";
import { checkAnswer } from "./answer-text";
import { writeProgramAnswer } from "./command-work";
import {
  createGoogleProvider,
  createOpenAiProvider,
  createVertexProvider,
  OPENROUTER_URL,
} from "./providers";
import type { ApiService, Performer } from "./settings";

const TIMEOUT_MS = 20 * 60 * 1000;

export interface AnswerJob {
  /** What was asked and answered before, oldest first. */
  previous: readonly { answer: string; prompt: string }[];
  prompt: string;
}

const languageModel = (service: ApiService, modelId: string) => {
  switch (service.type) {
    case "google": {
      return createGoogleProvider(service.secret)(modelId);
    }
    case "vertex": {
      return createVertexProvider(service.secret)(modelId);
    }
    case "openai": {
      return createOpenAiProvider(service.secret)(modelId);
    }
    // These two have no Responses API, which the default call uses.
    case "openrouter": {
      return createOpenAiProvider(service.secret, OPENROUTER_URL).chat(modelId);
    }
    case "custom": {
      return createOpenAiProvider(service.secret, service.baseUrl).chat(modelId);
    }
  }
};

const toMessages = ({ previous, prompt }: AnswerJob): ModelMessage[] => [
  ...previous.flatMap((turn): ModelMessage[] => [
    { content: turn.prompt, role: "user" },
    { content: turn.answer, role: "assistant" },
  ]),
  { content: prompt, role: "user" },
];

/**
 * Has a service or plugin answer one message. It streams, because Node gives up after five minutes
 * without an answer, and a script can take longer.
 */
export const writeAnswer = async (
  service: Performer,
  modelId: string,
  job: AnswerJob,
  signal: AbortSignal,
): Promise<string> => {
  if (service.type === "command" || service.type === "plugin") {
    return writeProgramAnswer(service, job, signal);
  }
  const abortSignal = AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]);
  let failure: unknown;
  const result = streamText({
    abortSignal,
    maxRetries: 0,
    messages: toMessages(job),
    model: languageModel(service, modelId),
    onError: ({ error }) => {
      failure = error;
    },
  });
  // The promises only say that nothing came. `onError` has the reason.
  const [text, finishReason] = await Promise.all([result.text, result.finishReason]).catch(
    (error: unknown) => {
      abortSignal.throwIfAborted();
      throw failure ?? error;
    },
  );
  abortSignal.throwIfAborted();
  if (failure !== undefined) {
    throw failure instanceof Error ? failure : new Error("The service failed.");
  }
  if (finishReason === "length") {
    throw new Error("The answer was cut off, because the model reached its limit.");
  }
  return checkAnswer(text);
};
