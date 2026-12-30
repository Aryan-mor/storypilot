import { setTimeout as sleep } from "node:timers/promises";

/** The jobs that run in tabgate. A quit aborts their signal, which also cancels them there. */
export const createTabgateJobs = (quit: AbortSignal) => {
  const running = new Set<Promise<unknown>>();

  return {
    isIdle: (): boolean => running.size === 0,
    run: <Result>(
      signal: AbortSignal,
      work: (signal: AbortSignal) => Promise<Result>,
    ): Promise<Result> => {
      const job = work(AbortSignal.any([signal, quit]));
      running.add(job);
      const forget = (): void => {
        running.delete(job);
      };
      void job.then(forget, forget);
      return job;
    },
    /** Waits until every job ended, but not longer than the time given. */
    settled: async (timeoutMs: number): Promise<void> => {
      await Promise.race([
        Promise.allSettled(running),
        sleep(timeoutMs, undefined, { ref: false }),
      ]);
    },
  };
};
export type TabgateJobs = ReturnType<typeof createTabgateJobs>;
