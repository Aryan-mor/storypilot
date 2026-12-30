import type { TabgateJobs } from "./tabgate-jobs";

const CANCEL_WAIT_MS = 1000;

interface QuitTools {
  app: {
    on: (
      event: "before-quit",
      listener: (event: { preventDefault: () => void }) => void,
    ) => unknown;
    quit: () => void;
  };
  jobs: TabgateJobs;
  quit: AbortController;
  /** Runs before the abort, so that the queue does not take it for a failed picture. */
  stopWork: () => void;
}

/** Holds the quit back for a moment, because `will-quit` waits for no order to stop. */
export const cancelOnQuit = ({ app, jobs, quit, stopWork }: QuitTools): void => {
  let isCancelling = false;
  app.on("before-quit", (event) => {
    if (isCancelling || jobs.isIdle()) {
      return;
    }
    isCancelling = true;
    event.preventDefault();
    stopWork();
    quit.abort();
    void jobs.settled(CANCEL_WAIT_MS).then(() => {
      app.quit();
    });
  });
};
