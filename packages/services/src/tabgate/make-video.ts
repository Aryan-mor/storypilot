import type { PictureFile } from "@packages/pictures/picture-file";
import { TABGATE_VIDEO_MODEL } from "./address";
import { tabgateHeaders } from "./headers";
import {
  cancel,
  findView,
  known,
  post,
  readResult,
  readView,
  type RequestJob,
  type Tracked,
} from "./run-request";
import { keptVideoSchema, videoResultSchema, type RequestView } from "./schemas";
import { hasCode, TabgateError } from "./tabgate-error";
import { askTabgate, type TabgateConnection } from "./tabgate-http";
import { toWireJson } from "./wire";

const RETRY_MS = 1000;
const STOPPED = "The video was stopped before Flow got it.";
/** Answers after which it is open whether tabgate has the job. */
const UNCLEAR: ReadonlySet<string> = new Set(["bad_response", "server_error", "unreachable"]);

/** One video, under an id that the caller saved before. */
export interface TabgateVideoJob {
  accounts?: readonly string[] | undefined;
  endFrame?: PictureFile | undefined;
  /** False when the request may already have gone out, and then nothing is posted again. */
  mayPost: boolean;
  /** The name of the Flow project in tabgate. */
  project?: string | undefined;
  prompt: string;
  requestId: string;
  startFrame: PictureFile;
}

export interface TabgateVideoHooks {
  onFlowProject?: ((path: string) => void) | undefined;
  /** Runs once it is certain that Flow got the request. */
  onSent: () => void;
  retryMs?: number | undefined;
  /** True once the person wants it stopped. Only what Flow did not get is cancelled. */
  shouldStop: () => boolean;
  /** Ends the following. It cancels nothing in tabgate. */
  signal: AbortSignal;
}

export type TabgateVideoOutcome =
  | { path: string; state: "done" }
  | { code: string; isSent: boolean; problem: string; state: "failed" }
  /** It may have gone out, and tabgate does not know what came of it. */
  | { state: "unknown" };

const toDataUrl = ({ bytes, mediaType }: PictureFile): string =>
  `data:${mediaType};base64,${Buffer.from(bytes).toString("base64")}`;

const toRequest = (job: TabgateVideoJob): RequestJob<typeof videoResultSchema> => ({
  body: toWireJson({
    allowCredits: true,
    imageUrl: toDataUrl(job.startFrame),
    model: TABGATE_VIDEO_MODEL,
    prompt: job.prompt,
    ...(job.endFrame && { endImageUrl: toDataUrl(job.endFrame) }),
  }),
  headers: tabgateHeaders({ accounts: job.accounts, project: job.project }),
  path: "/v1/videos/generations",
  result: videoResultSchema,
});

const failed = (code: string, problem: string, isSent: boolean): TabgateVideoOutcome => ({
  code,
  isSent,
  problem,
  state: "failed",
});

/** What tabgate wrote down, which outlives a restart. Undefined when nothing was sent. */
const findKept = async ({
  connection,
  id,
  signal,
}: Tracked): Promise<TabgateVideoOutcome | undefined> => {
  const path = `/tabgate/v1/videos/${id}`;
  try {
    const call = { method: "GET", path, signal } as const;
    const kept = await askTabgate(connection, call, keptVideoSchema);
    if (kept.status === "done" && kept.path !== null) {
      return { path: kept.path, state: "done" };
    }
    return kept.error ? failed(kept.error.code, kept.error.message, true) : { state: "unknown" };
  } catch (error) {
    if (hasCode(error, "not_found")) {
      return undefined;
    }
    throw error;
  }
};

const isRunning = ({ status }: RequestView): boolean =>
  status === "waiting" || status === "working";

const follow = async (
  tracked: Tracked,
  accepted: RequestView,
  { onFlowProject, onSent, shouldStop }: TabgateVideoHooks,
): Promise<TabgateVideoOutcome> => {
  let view = accepted;
  let isReported = false;
  for (;;) {
    if (view.flowProject !== null) {
      onFlowProject?.(view.flowProject);
    }
    if (view.sent && !isReported) {
      isReported = true;
      onSent();
    }
    if (!isRunning(view)) {
      break;
    }
    if (!view.sent && shouldStop()) {
      await cancel(tracked);
    }
    tracked.signal.throwIfAborted();
    view = await known(readView(tracked, view.revision));
  }
  if (view.status === "done") {
    const { data } = await readResult(tracked, videoResultSchema);
    return { path: data[0].path, state: "done" };
  }
  const { code, message } = view.error ?? { code: "request_stopped", message: STOPPED };
  return failed(code, message, view.sent);
};

/** Posts at most once. When no answer comes, only a later question tells whether it arrived. */
const postOnce = async (
  tracked: Tracked,
  job: TabgateVideoJob,
): Promise<RequestView | TabgateVideoOutcome> => {
  try {
    const accepted = (await post(tracked, toRequest(job))) ?? (await findView(tracked));
    if (accepted) {
      return accepted;
    }
  } catch (error) {
    // What tabgate refuses at the door was certainly not sent.
    if (error instanceof TabgateError && !UNCLEAR.has(error.code)) {
      return failed(error.code, error.message, false);
    }
    throw error;
  }
  throw new TabgateError("unreachable", "tabgate did not take the request.");
};

/** The request that tabgate has, or a new one. An outcome when there is nothing to follow. */
const takeUp = async (
  tracked: Tracked,
  job: TabgateVideoJob,
  shouldStop: () => boolean,
): Promise<RequestView | TabgateVideoOutcome> => {
  const running = await findView(tracked);
  if (running) {
    return running;
  }
  const kept = await findKept(tracked);
  if (kept) {
    return kept;
  }
  if (!job.mayPost) {
    return { state: "unknown" };
  }
  if (shouldStop()) {
    return failed("request_stopped", STOPPED, false);
  }
  return postOnce(tracked, job);
};

/** Runs or takes up one video in tabgate. Throws when tabgate cannot be reached to ask. */
export const runTabgateVideo = async (
  connection: TabgateConnection,
  job: TabgateVideoJob,
  hooks: TabgateVideoHooks,
): Promise<TabgateVideoOutcome> => {
  const { retryMs = RETRY_MS, shouldStop, signal } = hooks;
  signal.throwIfAborted();
  const tracked: Tracked = { connection, id: job.requestId, retryMs, signal };
  const taken = await takeUp(tracked, job, shouldStop);
  return "state" in taken ? taken : follow(tracked, taken, hooks);
};

/** Cancels the request unless Flow already got it. */
export const cancelTabgateVideo = async (
  connection: TabgateConnection,
  requestId: string,
): Promise<void> => {
  const { signal } = new AbortController();
  const tracked: Tracked = { connection, id: requestId, retryMs: RETRY_MS, signal };
  const view = await findView(tracked);
  if (view && isRunning(view) && !view.sent) {
    await cancel(tracked);
  }
};
