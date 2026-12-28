import { ApiError } from "../api-error";
import type { Turn } from "./turns";

export const CHAT_MODEL = "gemini-web";

interface Wanted {
  format?: string | undefined;
  model: string;
  n?: number | null | undefined;
  tools?: readonly unknown[] | null | undefined;
}

/** Refuses what would give a wrong result if it was ignored. */
export const checkSupported = ({ format, model, n, tools }: Wanted): void => {
  if (model !== CHAT_MODEL) {
    throw new ApiError("model_not_found", `The only chat model is ${CHAT_MODEL}.`);
  }
  if (tools && tools.length > 0) {
    throw new ApiError("unsupported_parameter", "Gemini cannot call tools.");
  }
  if ((n ?? 1) > 1) {
    throw new ApiError("unsupported_parameter", "Only one answer can be asked for.");
  }
  if (format === "json_schema") {
    const problem = "A JSON schema cannot be forced. Ask for JSON in a code block in the message.";
    throw new ApiError("unsupported_parameter", problem);
  }
};

export const checkLastTurn = (turns: readonly Turn[]): void => {
  const last = turns.at(-1);
  if (last?.role !== "user" || last.text.trim() === "") {
    throw new ApiError("invalid_request", "The last message must be a user message with text.");
  }
};
