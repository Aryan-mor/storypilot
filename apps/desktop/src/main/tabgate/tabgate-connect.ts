import { setTimeout as sleep } from "node:timers/promises";
import {
  createTabgateClient,
  type ConnectionRequest,
  type GrantedKey,
} from "@packages/services/tabgate/tabgate-client";
import { hasCode, TabgateError } from "@packages/services/tabgate/tabgate-error";

/** As shown to the person in tabgate. */
const APP_NAME = "StoryPilot";

/** By the code of tabgate's error. Its own text is shown for the others. */
const PROBLEMS = new Map([
  [
    "connect_busy",
    "tabgate has another connection request open, or too many failed. Open tabgate, then try again.",
  ],
  ["connect_denied", "StoryPilot was not allowed in tabgate."],
  ["connect_expired", "The request ran out. Connect again."],
]);

export const connectProblem = (error: unknown): string => {
  if (error instanceof TabgateError) {
    return PROBLEMS.get(error.code) ?? error.message;
  }
  return error instanceof Error ? error.message : String(error);
};

interface ConnectingTools {
  /** Runs one step at a time with everything else that changes the connection. */
  inTurn: <Result>(task: () => Promise<Result>) => Promise<Result>;
  /** Saves the key that the person allowed. */
  keep: (address: string, granted: GrantedKey) => Promise<void>;
  /** Runs when the wait is over, with the problem or an empty text. */
  onEnd: (problem: string) => Promise<void>;
  pollMs: number;
}

interface Opened extends ConnectionRequest {
  address: string;
}

const isOver = ({ expiresAt }: Opened): boolean => Date.now() >= expiresAt * 1000;

/** Asks tabgate for a key, and waits until the person answered there. */
export const createConnecting = ({ inTurn, keep, onEnd, pollMs }: ConnectingTools) => {
  /** Kept after a cancel, because tabgate takes no second request while one is open. */
  let opened: Opened | undefined;
  let waiting: AbortController | undefined;

  const end = async (problem: string): Promise<void> => {
    opened = undefined;
    waiting = undefined;
    await onEnd(problem);
  };

  /** Undefined while the person has not answered, or tabgate cannot be reached for a moment. */
  const redeem = async (request: Opened): Promise<GrantedKey | undefined> => {
    const client = createTabgateClient({ address: request.address });
    try {
      const granted = await client.redeem(request.id, request.verifier);
      if (granted || !isOver(request)) {
        return granted;
      }
    } catch (error) {
      if (!hasCode(error, "unreachable") || isOver(request)) {
        throw error;
      }
      return undefined;
    }
    throw new TabgateError("connect_expired", "The request ran out.");
  };

  /** True when there is nothing more to wait for. */
  const collect = async (request: Opened, signal: AbortSignal): Promise<boolean> => {
    if (signal.aborted) {
      return true;
    }
    try {
      const granted = await redeem(request);
      if (!granted) {
        return false;
      }
      await keep(request.address, granted);
      await end("");
    } catch (error) {
      await end(connectProblem(error));
    }
    return true;
  };

  const poll = async (request: Opened, signal: AbortSignal): Promise<void> => {
    while (!(await inTurn(() => collect(request, signal)))) {
      await sleep(pollMs, undefined, { signal });
    }
  };

  const cancel = (): void => {
    waiting?.abort();
    waiting = undefined;
  };

  return {
    cancel,
    /** The code to compare, while the person has not answered. */
    code: (): string | undefined => (waiting ? opened?.code : undefined),
    forget: (): void => {
      cancel();
      opened = undefined;
    },
    start: async (address: string): Promise<void> => {
      if (waiting) {
        return;
      }
      if (opened?.address !== address || isOver(opened)) {
        const client = createTabgateClient({ address });
        opened = { ...(await client.connect(APP_NAME)), address };
      }
      waiting = new AbortController();
      // A cancel ends the wait with an error, which says nothing new.
      void poll(opened, waiting.signal).catch(() => undefined);
    },
  };
};
