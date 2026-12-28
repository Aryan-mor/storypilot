import type { ApiActivity } from "@packages/bridge/api/activity";
import type { ExtensionStatus } from "@packages/bridge/extension-link/extension-link";
import { progressText } from "@packages/bridge/step-texts";
import { SITE_NAMES, SITES, type WarningLock } from "@packages/bridge/warnings/warning-lock";

const EXTENSION = {
  connected: "connected",
  offline: "paired, waiting for Chrome",
  unpaired: 'not paired. Type "pair" for a code',
} as const;

export const describeExtension = (status: ExtensionStatus): string =>
  `Chrome extension: ${status.state === "unavailable" ? status.problem : EXTENSION[status.state]}`;

export const describeActivity = ({ running, waiting }: ApiActivity): string => {
  const now = running ? progressText(running) : "No request is running.";
  return waiting > 0 ? `${now} (${waiting} waiting)` : now;
};

export const describeWarnings = (warnings: WarningLock): string[] =>
  SITES.flatMap((site) => {
    const problem = warnings.read(site);
    return problem === undefined
      ? []
      : [
          `${SITE_NAMES[site]} warned: ${problem}`,
          `Look at it in ${SITE_NAMES[site]}, then type "unlock ${site}".`,
        ];
  });
