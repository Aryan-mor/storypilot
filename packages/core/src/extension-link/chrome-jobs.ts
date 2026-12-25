import { randomUUID } from "node:crypto";
import type { JobOrder, JobReport } from "@packages/protocol/jobs";
import type { OnConnected } from "@packages/protocol/peer";
import type { Problem } from "../problem";

interface JobHooks {
  /** The connection is gone, so nothing more comes. */
  onLost: () => void;
  onReport: (report: JobReport) => void;
}

export interface ChromeJob {
  /** Lets the next job start. */
  end: () => void;
  id: string;
  send: (order: JobOrder) => void;
}

export interface ChromeJobs {
  onConnected: OnConnected<JobReport, JobOrder>;
  start: (hooks: JobHooks) => Problem | { job: ChromeJob; ok: true };
}

interface RunningJob extends JobHooks {
  id: string;
  send: (order: JobOrder) => void;
}

/** Every order that starts a job says which Google accounts it may use. */
const withAccounts = (order: JobOrder, accounts: readonly string[]): JobOrder =>
  (order.type === "pictureStart" || order.type === "chatStart") && accounts.length > 0
    ? { ...order, accounts: [...accounts] }
    : order;

/** Everything the extension does goes through here, one job at a time over the one connection. */
export const createChromeJobs = (readAccounts: () => readonly string[] = () => []): ChromeJobs => {
  let connected: RunningJob["send"] | undefined;
  let running: RunningJob | undefined;

  return {
    onConnected: (send) => {
      connected = send;
      return {
        closed: () => {
          if (connected === send) {
            connected = undefined;
          }
          if (running?.send === send) {
            running.onLost();
          }
        },
        receive: (report) => {
          if (running?.id === report.id) {
            running.onReport(report);
          }
        },
      };
    },
    start: (hooks) => {
      if (running) {
        return { ok: false, problem: "StoryPilot is already working in Chrome. Wait, or stop it." };
      }
      if (!connected) {
        return { ok: false, problem: "Connect the Chrome extension first." };
      }
      const job = { ...hooks, id: randomUUID(), send: connected };
      running = job;
      return {
        job: {
          end: () => {
            if (running === job) {
              running = undefined;
            }
          },
          id: job.id,
          send: (order) => {
            job.send(withAccounts(order, readAccounts()));
          },
        },
        ok: true,
      };
    },
  };
};
