import { describe, expect, it } from "vitest";
import type { TabgateSituation } from "../../../../shared/tabgate";
import { viewOfTabgate, type TabgateAction } from "./tabgate-view";

const CASES: [TabgateSituation, TabgateAction[], string][] = [
  [{ state: "notInstalled" }, ["getTabgate", "lookAgain", "enterManually"], "was not found"],
  [{ state: "notRunning" }, ["start"], "installed but not running"],
  [{ state: "otherProgram" }, ["lookAgain", "enterManually"], "Nothing was sent to it"],
  [{ state: "tooOld" }, ["getUpdate"], "0.2.0 or newer"],
  [{ problem: "", state: "notConnected" }, ["connect"], "running on this computer"],
  [{ code: "K7QM", state: "waiting" }, ["open", "cancel"], "must be K7QM"],
  [{ state: "removed" }, ["connectAgain"], "removed in tabgate"],
  [{ state: "chromeNotPaired" }, ["open"], "pair the Chrome extension"],
  [{ state: "chromeOffline" }, ["open"], "Chrome is closed"],
  [
    { state: "warning", warnings: [{ message: "Unusual activity", site: "flow" }] },
    ["open"],
    "Google Flow: Unusual activity",
  ],
  [{ state: "ready" }, [], "Ready."],
];

describe("the card of tabgate", () => {
  it.each(CASES)("says how it is and what to do: %o", (situation, actions, text) => {
    const view = viewOfTabgate({ ...situation, hasConnection: false });
    expect(view.actions).toEqual(actions);
    expect(view.lines.join(" ")).toContain(text);
  });
});
