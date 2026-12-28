import type { ApiActivity } from "@packages/bridge/api/activity";
import type { ExtensionStatus } from "@packages/bridge/extension-link/extension-link";
import type { WarningLock } from "@packages/bridge/warnings/warning-lock";
import { describeActivity, describeExtension, describeWarnings } from "./describe";

/** What the bridge tells the person while it runs. */
export interface Report {
  activity: (activity: ApiActivity) => void;
  extension: (status: ExtensionStatus) => void;
  warnings: (warnings: WarningLock) => void;
}

/** Writes each change once. */
export const createReport = (write: (text: string) => void): Report => {
  const last = new Map<keyof Report, string>();
  const writeChange = (kind: keyof Report, text: string): void => {
    if (text !== last.get(kind)) {
      last.set(kind, text);
      if (text) {
        write(text);
      }
    }
  };

  return {
    activity: (activity) => {
      writeChange("activity", describeActivity(activity));
    },
    extension: (status) => {
      writeChange("extension", describeExtension(status));
    },
    warnings: (warnings) => {
      writeChange("warnings", describeWarnings(warnings).join("\n"));
    },
  };
};
