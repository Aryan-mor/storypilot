import { ServiceWarning } from "@packages/core/run-abortable";
import type { PictureProject } from "@packages/core/stories/picture-project";
import { flowProjectPathSchema } from "@packages/db/stories/google-paths";
import { createTabgateClient } from "@packages/services/tabgate/tabgate-client";
import { hasCode, TabgateError } from "@packages/services/tabgate/tabgate-error";
import type { TabgateConnection } from "@packages/services/tabgate/tabgate-http";
import type { Accounts } from "../../shared/accounts";
import type { TabgateJobs } from "./tabgate-jobs";
import type { TabgateSettings } from "./tabgate-store";

export const NOT_CONNECTED =
  "tabgate is not connected. Open Connections to connect it, or choose another service.";

export const NOT_RUNNING =
  "tabgate is not running. Start it, under Connections, or choose another service.";

const NO_ANSWER = "tabgate did not answer. Look in Flow or Gemini before you try again.";

/** What the sources of tabgate need. */
export interface TabgateSourceTools {
  /** Read at each job, because the user can change the list between two. */
  accounts: () => Accounts;
  /** Undefined while no connection is saved. */
  connection: () => TabgateSettings | undefined;
  jobs: TabgateJobs;
  retryMs?: number;
}

/** The server proves that it knows the key before the key is sent to it. */
export const proveTabgate = async ({
  address,
  app_id: appId,
  key,
}: TabgateSettings): Promise<TabgateConnection> => {
  try {
    await createTabgateClient({ address, key }).prove(appId);
  } catch (error) {
    if (hasCode(error, "unreachable")) {
      throw new Error(NOT_RUNNING, { cause: error });
    }
    if (hasCode(error, "app_not_found")) {
      throw new Error(NOT_CONNECTED, { cause: error });
    }
    throw error;
  }
  return { address, key };
};

/**
 * Tells tabgate about the Flow project of a story. Gives what keeps the project that a job really
 * opened.
 */
export const useFlowProject = async (
  connection: TabgateConnection,
  target: PictureProject,
): Promise<(path: string) => void> => {
  const onOpened = (path: string): void => {
    const parsed = flowProjectPathSchema.safeParse(path);
    if (parsed.success) {
      target.onOpened(parsed.data);
    }
  };
  const known = await createTabgateClient(connection).putProject(target.name, target.saved);
  // tabgate can know a project that was never saved here.
  if (target.saved === null && known !== null) {
    onOpened(known);
  }
  return onOpened;
};

/** A failure of a job, as the picture maker and the chat writer read it. */
export const jobError = (error: unknown): unknown => {
  if (error instanceof TabgateError && error.isWarning) {
    return new ServiceWarning(error.message, { cause: error });
  }
  return hasCode(error, "unreachable") ? new Error(NO_ANSWER, { cause: error }) : error;
};
