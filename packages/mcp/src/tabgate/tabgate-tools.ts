import { z } from "zod";
import { defineTool } from "../define-tool";
import { READ } from "../hints";

const LIFTING =
  "Stop work with the warned site, and tell the user. Other services keep working. Only the user can lift the warning, with a click on tabgate's own page, after looking at the site.";

/** What the user has to do, by the state. Null when there is nothing to do. */
const NEXT_STEPS = {
  chromeNotPaired: "Ask the user to pair the Chrome extension on tabgate's page.",
  chromeOffline: "Ask the user to open Chrome and to check that tabgate's extension is on.",
  notConnected: "Ask the user to connect tabgate under Connections in StoryPilot.",
  notInstalled: "tabgate was not found. Ask the user to install it, or to start it.",
  notRunning: "Ask the user to start tabgate, under Connections in StoryPilot.",
  otherProgram:
    "Another program answers at tabgate's address. Ask the user to look under Connections in StoryPilot.",
  ready: null,
  removed:
    "The connection was removed in tabgate. Ask the user to connect again under Connections in StoryPilot.",
  tooOld: "Ask the user to update tabgate.",
  waiting: "Ask the user to allow StoryPilot in tabgate. StoryPilot shows the code to compare.",
  warning: LIFTING,
} as const satisfies Record<string, string | null>;

type TabgateStateName = keyof typeof NEXT_STEPS;

/** How things are with tabgate. Only what the tool picks from it reaches an agent. */
export interface TabgateReport {
  /** The work for which the user chose Gemini or Flow. */
  isUsedFor: readonly ("chat" | "picture")[];
  state: {
    state: TabgateStateName;
    warnings?: readonly { message: string; site: string }[];
  };
  /** Null while tabgate does not answer. */
  version: string | null;
}

/** A notice of Google can name the signed-in account. */
const withoutAddresses = (text: string): string => text.replaceAll(/[^\s@]+@[^\s@]+/g, "[account]");

/** Only the user can act on a warning, so it counts also while nothing uses tabgate. */
const nextStep = ({ isUsedFor, state: { state } }: TabgateReport): string | null =>
  state === "warning" || isUsedFor.length > 0 ? NEXT_STEPS[state] : null;

export const TABGATE_TOOLS = [
  defineTool({
    annotations: READ,
    description:
      "Read whether tabgate, which offers Gemini and Google Flow, is ready. Connecting it is done only by the user in the app, and lifting a warning only by the user on tabgate's own page.",
    input: z.object({}),
    name: "tabgate_status",
    run: async ({ tabgate }) => {
      const report = await tabgate.read();
      const { isUsedFor, state, version } = report;
      return {
        isUsedFor,
        nextStep: nextStep(report),
        state: state.state,
        version,
        warnings: (state.warnings ?? []).map(({ message, site }) => ({
          problem: withoutAddresses(message),
          site,
        })),
      };
    },
  }),
];
