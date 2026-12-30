import type { TabgateSite } from "@packages/services/tabgate/schemas";
import type { TabgateState } from "../../../../shared/tabgate";

export type TabgateButton =
  | "cancel"
  | "connect"
  | "connectAgain"
  | "getTabgate"
  | "getUpdate"
  | "lookAgain"
  | "open"
  | "start";

/** `enterManually` opens a form. Every other action is a plain button. */
export type TabgateAction = TabgateButton | "enterManually";

export interface TabgateView {
  actions: readonly TabgateAction[];
  lines: readonly string[];
}

const SITE_TITLES: Record<TabgateSite, string> = { flow: "Google Flow", gemini: "Gemini" };

const view = (actions: readonly TabgateAction[], ...lines: string[]): TabgateView => ({
  actions,
  lines,
});

/** What the card says and offers in each state. No state offers to lift a warning. */
export const viewOfTabgate = (state: TabgateState): TabgateView => {
  switch (state.state) {
    case "notInstalled": {
      return view(
        ["getTabgate", "lookAgain", "enterManually"],
        "tabgate was not found. It lets StoryPilot use Gemini and Google Flow in your own Chrome. Install it, or start it if you already have it.",
      );
    }
    case "notRunning": {
      return view(["start"], "tabgate is installed but not running.");
    }
    case "otherProgram": {
      return view(
        ["lookAgain", "enterManually"],
        "Another program answers at tabgate's address. Nothing was sent to it.",
      );
    }
    case "tooOld": {
      return view(["getUpdate"], "This tabgate is too old. Update it to 0.2.0 or newer.");
    }
    case "notConnected": {
      return view(["connect"], "tabgate is running on this computer.");
    }
    case "waiting": {
      return view(
        ["open", "cancel"],
        `Allow StoryPilot in tabgate. The code there must be ${state.code}.`,
      );
    }
    case "removed": {
      return view(["connectAgain"], "This connection was removed in tabgate.");
    }
    case "chromeNotPaired": {
      return view(["open"], "Connected. Now pair the Chrome extension in tabgate.");
    }
    case "chromeOffline": {
      return view(["open"], "Connected. Chrome is closed or the extension is off.");
    }
    case "warning": {
      return view(
        ["open"],
        ...state.warnings.map(({ message, site }) => `${SITE_TITLES[site]}: ${message}`),
        "Look at it in Chrome before you go on. Then lift the warning in tabgate.",
      );
    }
    case "ready": {
      return view([], "Ready. Gemini and Google Flow are used through tabgate.");
    }
  }
};
