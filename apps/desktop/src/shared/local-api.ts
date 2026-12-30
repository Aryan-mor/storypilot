import type { ApiActivity } from "@packages/bridge/api/activity";
import type { Site } from "@packages/bridge/warnings/warning-lock";
import type { DoorStatus } from "@packages/mcp/door/keyed-door";

export type { ApiActivity } from "@packages/bridge/api/activity";
export type { Site } from "@packages/bridge/warnings/warning-lock";

export interface LocalApiState {
  activity: ApiActivity;
  status: DoorStatus;
  /** The sites that wait for the user to look at them, whoever's request brought the warning. */
  warnings: readonly { problem: string; site: Site }[];
}

export interface LocalApi {
  /** Puts the setup on the clipboard, because it contains the key and the UI never sees that. */
  copySetup: () => Promise<void>;
  onState: (onChange: (state: LocalApiState) => void) => () => void;
  read: () => Promise<LocalApiState>;
  renewKey: () => Promise<void>;
  /** Stops the request that runs now. */
  stop: () => Promise<void>;
  turnOff: () => Promise<void>;
  turnOn: () => Promise<void>;
  unlockSite: (site: Site) => Promise<void>;
}
