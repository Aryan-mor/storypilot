import type { JobProgress, Run } from "./run";

/** What the API is doing, for the host to show. */
export interface ApiActivity {
  /** The request that Gemini or Flow works on. */
  running: JobProgress | undefined;
  /** How many requests wait for their turn. */
  waiting: number;
}

interface Activity {
  changed: () => void;
  read: () => ApiActivity;
  /** Stops the request that runs now. */
  stop: () => void;
  stopAll: () => void;
  track: (run: Run) => Run;
}

/** Follows every run until it has an outcome. */
export const createActivity = (onChange: () => void = () => undefined): Activity => {
  const runs = new Set<Run>();
  const running = (): Run | undefined => [...runs].find((run) => run.progress().step !== "inLine");

  return {
    changed: onChange,
    read: () => {
      const current = running();
      return { running: current?.progress(), waiting: runs.size - (current ? 1 : 0) };
    },
    stop: () => {
      running()?.cancel();
    },
    stopAll: () => {
      // The last ones first, so that none that waits starts in between.
      for (const run of [...runs].reverse()) {
        run.cancel();
      }
    },
    track: (run) => {
      runs.add(run);
      void run.outcome.then(() => {
        runs.delete(run);
        onChange();
      });
      onChange();
      return run;
    },
  };
};
