import type { Run } from "./run";

const KEEP_MS = 30 * 60 * 1000;

/** One request that waits for a run. */
export interface Attachment {
  /** The answer reached the caller, so the same request again is a new one. */
  delivered: () => void;
  /** The caller left before the answer. */
  left: () => void;
  run: Run;
}

/**
 * Keeps the runs whose caller left after the message was sent. The same request then gets that
 * run instead of sending the message again.
 */
export const createKeptRuns = (): ((key: string, start: () => Run) => Attachment) => {
  const kept = new Map<string, Run>();

  const forget = (key: string, run: Run): void => {
    if (kept.get(key) === run) {
      kept.delete(key);
    }
  };

  const keep = async (key: string, run: Run): Promise<void> => {
    kept.set(key, run);
    const outcome = await run.outcome;
    // What the user stopped is asked for anew.
    if (!outcome.ok && outcome.error.code === "request_stopped") {
      forget(key, run);
      return;
    }
    setTimeout(() => {
      forget(key, run);
    }, KEEP_MS).unref();
  };

  return (key, start) => {
    const run = kept.get(key) ?? start();
    return {
      delivered: () => {
        forget(key, run);
      },
      left: () => {
        if (run.isSent()) {
          void keep(key, run);
        } else {
          // A kept run can come back to a step where nothing was sent.
          forget(key, run);
          run.cancel();
        }
      },
      run,
    };
  };
};
