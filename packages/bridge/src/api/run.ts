import type { ChatStep } from "@packages/protocol/chat-steps";
import type { PictureStep } from "@packages/protocol/picture-options";
import type { RefusalReason } from "../extension-link/chrome-jobs";
import type { Problem } from "../problem";
import { ApiError, toApiError, type ApiErrorCode } from "./api-error";
import type { SseEvent } from "./sse";

/** What the caller gets when the job worked. */
export interface Reply {
  body: unknown;
  events: readonly SseEvent[];
}

export type Outcome = { error: ApiError; ok: false } | { ok: true; reply: Reply };

/** How far a job is. */
export type JobProgress =
  | { kind: "message"; step: ChatStep | "inLine" }
  | { kind: "picture"; step: PictureStep | "inLine" };

/** One job that was asked for over the API. */
export interface Run {
  /** Stops the job. A caller that left does this only while nothing was sent. */
  cancel: () => void;
  /** Whether the site may have the message or the picture, so that it must not be sent again. */
  isSent: () => boolean;
  /** Never rejects, because nobody may be waiting for it. */
  outcome: Promise<Outcome>;
  progress: () => JobProgress;
}

/** A checked request that starts a job. */
export interface Plan {
  /** What makes two requests the same, when the body alone cannot tell. */
  content?: string;
  /** Sends the job. Throws when nothing was sent. */
  start: (onProgress: () => void) => Run;
  /** How a failure looks in the stream. Set only when the caller asked for a stream. */
  streamError?: ((error: ApiError) => SseEvent) | undefined;
}

const REFUSALS = {
  busy: "line_full",
  lineFull: "line_full",
  offline: "extension_offline",
  warning: "site_warning",
} as const satisfies Record<RefusalReason, ApiErrorCode>;

export const failureCode = (
  isWarning: boolean,
  reason: RefusalReason | undefined,
): ApiErrorCode => {
  if (reason) {
    return REFUSALS[reason];
  }
  return isWarning ? "site_warning" : "page_failed";
};

/** For a job that could not even start. */
export const refusalError = (refused: Problem & { reason?: RefusalReason }): ApiError =>
  new ApiError(failureCode(false, refused.reason), refused.problem);

/** The outcome of a run, which the hooks of its job settle once. */
export const createOutcome = (
  onSettle: () => void = () => undefined,
): {
  fail: (code: ApiErrorCode, message: string) => void;
  outcome: Promise<Outcome>;
  succeed: (reply: () => Reply) => void;
} => {
  const { promise: outcome, resolve } = Promise.withResolvers<Outcome>();
  const settle = (result: Outcome): void => {
    onSettle();
    resolve(result);
  };
  return {
    fail: (code, message) => {
      settle({ error: new ApiError(code, message), ok: false });
    },
    outcome,
    // Never throws: a hook of a job that throws would close the connection to the extension.
    succeed: (reply) => {
      try {
        settle({ ok: true, reply: reply() });
      } catch (error) {
        settle({ error: toApiError(error), ok: false });
      }
    },
  };
};
