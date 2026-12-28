import type { ApiError } from "../api-error";
import type { SseEvent } from "../sse";
import type { Run } from "./ask-gemini";

/** A checked request that sends a message. */
export interface MessagePlan {
  /** How a failure looks after the stream was opened. */
  errorEvent: (error: ApiError) => SseEvent;
  isStream: boolean;
  /** Finds the chat and sends the message. Throws when nothing was sent. */
  start: () => Run;
}
