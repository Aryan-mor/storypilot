import type { TabgateSite } from "@packages/services/tabgate/schemas";
import type { TabgateState } from "../../shared/tabgate";

const LOOK_EVERY_MS = 5000;

/** Work of the app that can wait for a warning of one site. */
export interface WarnedSite {
  isWarned: () => boolean;
  site: TabgateSite;
  /** Runs when tabgate no longer holds the warning. */
  warningGone: () => void;
}

interface WarningWatchTools {
  everyMs?: number;
  read: () => Promise<TabgateState>;
  sites: readonly WarnedSite[];
}

/** Only an answer to the key says which warnings tabgate holds. */
const isGone = (state: TabgateState, site: TabgateSite): boolean => {
  switch (state.state) {
    case "chromeNotPaired":
    case "chromeOffline":
    case "ready": {
      return true;
    }
    case "warning": {
      return !state.warnings.some((warning) => warning.site === site);
    }
    case "notConnected":
    case "notInstalled":
    case "notRunning":
    case "otherProgram":
    case "removed":
    case "tooOld":
    case "waiting": {
      return false;
    }
  }
};

/**
 * Asks tabgate while work waits for a warning. Only the person lifts it, on tabgate's own page; this
 * only learns that they did.
 */
export const createWarningWatch = ({ everyMs = LOOK_EVERY_MS, read, sites }: WarningWatchTools) => {
  const look = async (): Promise<void> => {
    // Before the question, so that a warning that comes meanwhile is not taken for a lifted one.
    const waiting = sites.filter(({ isWarned }) => isWarned());
    if (waiting.length === 0) {
      return;
    }
    const state = await read();
    for (const { site, warningGone } of waiting) {
      if (isGone(state, site)) {
        warningGone();
      }
    }
  };

  const timer = setInterval(() => {
    void look().catch(() => undefined);
  }, everyMs);

  return {
    close: (): void => {
      clearInterval(timer);
    },
    look,
  };
};
