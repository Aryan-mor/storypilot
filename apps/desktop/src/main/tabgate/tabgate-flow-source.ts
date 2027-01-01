import type { FlowSource } from "@packages/core/flow-video/flow-source";
import { TABGATE_VIDEOS } from "@packages/services/tabgate/address";
import { cancelTabgateVideo, runTabgateVideo } from "@packages/services/tabgate/make-video";
import { createTabgateClient } from "@packages/services/tabgate/tabgate-client";
import type { TabgateConnection } from "@packages/services/tabgate/tabgate-http";
import {
  NOT_CONNECTED,
  proveTabgate,
  useFlowProject,
  type TabgateSourceTools,
} from "./tabgate-job";
import type { TabgateSettings } from "./tabgate-store";

export const NO_VIDEOS =
  "This tabgate cannot make videos. Update it to version 0.5.0 or newer, and its extension in Chrome.";

interface Connected {
  connection: TabgateConnection;
  settings: TabgateSettings;
}

/**
 * Flow videos through tabgate. They are not among the jobs that a quit cancels: a video that was
 * asked for stays in tabgate, and is taken up at the next start.
 */
export const createTabgateFlowSource = ({
  accounts,
  connection: saved,
  retryMs,
}: TabgateSourceTools): FlowSource => {
  const connect = async (): Promise<Connected> => {
    const settings = saved();
    if (!settings) {
      throw new Error(NOT_CONNECTED);
    }
    return { connection: await proveTabgate(settings), settings };
  };

  return {
    cancel: async (requestId) => {
      const { connection } = await connect();
      await cancelTabgateVideo(connection, requestId);
    },
    check: async () => {
      const { connection, settings } = await connect();
      const { capabilities } = await createTabgateClient(connection).hello();
      if (!capabilities.includes(TABGATE_VIDEOS)) {
        throw new Error(NO_VIDEOS);
      }
      return settings.app_id;
    },
    run: async (order, { onSent, shouldStop, signal }) => {
      const { connection } = await connect();
      const onFlowProject = await useFlowProject(connection, order.project).catch(() => undefined);
      const { endFrame, mayPost, project, prompt, requestId, startFrame } = order;
      const outcome = await runTabgateVideo(
        connection,
        {
          accounts: accounts(),
          endFrame,
          mayPost,
          project: project.name,
          prompt,
          requestId,
          startFrame,
        },
        { onFlowProject, onSent, retryMs, shouldStop, signal },
      );
      return outcome.state === "done" ? { file: outcome.path, state: "done" } : outcome;
    },
  };
};
