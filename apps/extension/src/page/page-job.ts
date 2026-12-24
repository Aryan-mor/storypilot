import { MAX_PROBLEM_LENGTH } from "@packages/protocol/limits";
import { openBanner } from "./banner";
import { PageProblem } from "./page-problem";

interface Failure {
  id: string;
  isWarning: boolean;
  problem: string;
}

interface PageJobOptions<Step extends string, Message> {
  /** What the banner says during each step. */
  bannerTexts: Record<Step, string>;
  /** Closing it stops the work. */
  port: chrome.runtime.Port;
  toFailed: (failure: Failure) => Message;
  toStep: (id: string, step: Step) => Message;
}

interface Work<Step, Message> {
  onStep: (step: Step) => void;
  send: (message: Message) => void;
  signal: AbortSignal;
}

interface PageJob<Step, Message> {
  /** Does the one job of this connection, with a banner in which the user can stop it. */
  run: (id: string, work: (tools: Work<Step, Message>) => Promise<void>) => Promise<void>;
  stop: () => void;
}

/** What a job in a page needs, whatever the site is. */
export const createPageJob = <Step extends string, Message>({
  bannerTexts,
  port,
  toFailed,
  toStep,
}: PageJobOptions<Step, Message>): PageJob<Step, Message> => {
  const stopping = new AbortController();
  const { signal } = stopping;

  const stop = (): void => {
    stopping.abort();
  };

  const send = (message: Message): void => {
    if (!signal.aborted) {
      port.postMessage(message);
    }
  };

  const fail = (id: string, error: unknown): void => {
    const problem = error instanceof Error ? error.message : String(error);
    send(
      toFailed({
        id,
        isWarning: error instanceof PageProblem && error.isWarning,
        problem: problem.slice(0, MAX_PROBLEM_LENGTH),
      }),
    );
  };

  port.onDisconnect.addListener(stop);

  return {
    run: async (id, work) => {
      const banner = openBanner(() => {
        fail(id, new PageProblem("You stopped it in Chrome."));
        stop();
      });
      const onStep = (step: Step): void => {
        banner.show(bannerTexts[step]);
        send(toStep(id, step));
      };
      try {
        await work({ onStep, send, signal });
      } catch (error) {
        fail(id, error);
      } finally {
        stop();
        banner.remove();
      }
    },
    stop,
  };
};
