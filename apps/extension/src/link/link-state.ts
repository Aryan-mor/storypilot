import type { RefusalReason } from "@packages/protocol/messages";

export const LINK_STATES = ["connected", "offline", "unpaired"] as const;
export type LinkState = (typeof LINK_STATES)[number];

export type PairProblem = "appClosed" | RefusalReason;

/** Chrome's session storage: the popup reads the state that the background worker writes. */
export const LINK_STATE_KEY = "linkState";
