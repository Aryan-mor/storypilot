import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import type { z } from "zod";
import { requestViewSchema, type RequestView } from "./schemas";
import { hasCode, TabgateError } from "./tabgate-error";
import { askTabgate, callTabgate, readReply, type TabgateConnection } from "./tabgate-http";

const POST_TIMEOUT_MS = 60_000;
const WAIT_SECONDS = 20;
/** Above the longest that tabgate holds a question. */
const POLL_TIMEOUT_MS = 35_000;
const CANCEL_TIMEOUT_MS = 1000;
const POLL_TRIES = 5;
const RETRY_MS = 1000;

export const RESTARTED = "tabgate was restarted. Look in Flow or Gemini before you try again.";

export interface RequestJob<Schema extends z.ZodType> {
  body: string;
  headers: Readonly<Record<string, string>>;
  /** The OpenAI-style address, such as `/v1/images/generations`. */
  path: string;
  result: Schema;
}

export interface RequestHooks {
  /** Runs with each state that tabgate reports, also the last one of a failed request. */
  onView: (view: RequestView) => void;
  /** Between two tries to reach tabgate again. */
  retryMs?: number | undefined;
  signal: AbortSignal;
}

/** A request that is followed under an id that this app chose. */
export interface Tracked {
  connection: TabgateConnection;
  id: string;
  retryMs: number;
  signal: AbortSignal;
}

const requestPath = (id: string): string => `/tabgate/v1/requests/${id}`;

/** A question changes nothing, so it is asked again while tabgate does not answer. */
export const retrying = async <Result>(
  { retryMs, signal }: Tracked,
  ask: () => Promise<Result>,
): Promise<Result> => {
  for (let tries = 1; ; tries += 1) {
    try {
      return await ask();
    } catch (error) {
      if (!hasCode(error, "unreachable") || tries >= POLL_TRIES) {
        throw error;
      }
      await sleep(retryMs, undefined, { signal });
    }
  }
};

/** After tabgate accepted a request, only a restart makes it unknown. */
export const known = async <Result>(answer: Promise<Result>): Promise<Result> => {
  try {
    return await answer;
  } catch (error) {
    throw hasCode(error, "request_not_found") ? new TabgateError("restarted", RESTARTED) : error;
  }
};

export const readView = (tracked: Tracked, after?: number): Promise<RequestView> => {
  const { connection, id, signal } = tracked;
  const query = after === undefined ? "" : `?after=${String(after)}&wait=${String(WAIT_SECONDS)}`;
  const path = `${requestPath(id)}${query}`;
  const call = { method: "GET", path, signal, timeoutMs: POLL_TIMEOUT_MS } as const;
  return retrying(tracked, () => askTabgate(connection, call, requestViewSchema));
};

/** Undefined when tabgate does not know the id. */
export const findView = async (tracked: Tracked): Promise<RequestView | undefined> => {
  try {
    return await readView(tracked);
  } catch (error) {
    if (hasCode(error, "request_not_found")) {
      return undefined;
    }
    throw error;
  }
};

/** Undefined when no answer came. What tabgate refuses is thrown. */
export const post = async (
  { connection, id }: Tracked,
  { body, headers, path }: RequestJob<z.ZodType>,
): Promise<RequestView | undefined> => {
  // Without the signal: a stop must not leave it open whether tabgate has the job.
  const call = {
    body,
    headers: { ...headers, Prefer: "respond-async", "X-Tabgate-Request-Id": id },
    method: "POST",
    path,
    timeoutMs: POST_TIMEOUT_MS,
  } as const;
  try {
    return await askTabgate(connection, call, requestViewSchema);
  } catch (error) {
    if (hasCode(error, "unreachable")) {
      return undefined;
    }
    throw error;
  }
};

/**
 * Hands the job to tabgate. When no answer comes, it is sent once more, and only if tabgate says
 * that it does not know the id.
 */
const submit = async (tracked: Tracked, job: RequestJob<z.ZodType>): Promise<RequestView> => {
  const first = (await post(tracked, job)) ?? (await findView(tracked));
  if (first) {
    return first;
  }
  tracked.signal.throwIfAborted();
  const second = (await post(tracked, job)) ?? (await findView(tracked));
  if (second) {
    return second;
  }
  throw new TabgateError("unreachable", "tabgate did not take the request.");
};

const follow = async (
  tracked: Tracked,
  accepted: RequestView,
  onView: RequestHooks["onView"],
): Promise<void> => {
  let view = accepted;
  onView(view);
  while (view.status === "waiting" || view.status === "working") {
    tracked.signal.throwIfAborted();
    view = await known(readView(tracked, view.revision));
    onView(view);
  }
  if (view.status !== "done") {
    const { code, message } = view.error ?? {
      code: "request_stopped",
      message: "The request was stopped.",
    };
    throw new TabgateError(code, message);
  }
};

export const readResult = <Schema extends z.ZodType>(
  tracked: Tracked,
  schema: Schema,
): Promise<z.output<Schema>> => {
  const { connection, id, signal } = tracked;
  const path = `${requestPath(id)}/result`;
  const call = { method: "GET", path, signal, timeoutMs: POLL_TIMEOUT_MS } as const;
  return known(
    retrying(tracked, async () => readReply(await callTabgate(connection, call), schema)),
  );
};

export const cancel = async ({ connection, id }: Tracked): Promise<void> => {
  try {
    const path = `${requestPath(id)}/cancel`;
    await callTabgate(connection, { method: "POST", path, timeoutMs: CANCEL_TIMEOUT_MS });
  } catch {
    // The stop stands. tabgate ends a waiting request that nobody asks about.
  }
};

/** Runs one job in tabgate to its end. A stop of the signal also cancels it there. */
export const runRequest = async <Schema extends z.ZodType>(
  connection: TabgateConnection,
  job: RequestJob<Schema>,
  { onView, retryMs = RETRY_MS, signal }: RequestHooks,
): Promise<z.output<Schema>> => {
  signal.throwIfAborted();
  const tracked: Tracked = { connection, id: randomUUID(), retryMs, signal };
  try {
    const accepted = await submit(tracked, job);
    signal.throwIfAborted();
    await follow(tracked, accepted, onView);
    return await readResult(tracked, job.result);
  } catch (error) {
    if (signal.aborted) {
      await cancel(tracked);
      signal.throwIfAborted();
    }
    throw error;
  }
};
