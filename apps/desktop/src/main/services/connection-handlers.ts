import { ipcMain } from "electron";
import { stat } from "node:fs/promises";
import { failed, type ConnectionTestResult } from "@packages/services/connection-result";
import { testConnection, type ChromeLinkState } from "@packages/services/connection-test";
import type { InstalledPlugin } from "@packages/services/plugin-manifest";
import type { PostizConnection } from "@packages/social/postiz";
import { connectionTestInputSchema, type ConnectionTestInput } from "../../shared/connection-test";
import { TEST_CONNECTION_CHANNEL } from "../../shared/service-channels";
import type { PluginFolder } from "./plugin-folder";
import type { ServiceState } from "./service-store";
import { draftTarget, listConnections, savedTarget, type Listed } from "./test-target";

export interface ConnectionTestTools {
  chromeState: () => ChromeLinkState;
  plugins: PluginFolder;
  postiz: () => PostizConnection | undefined;
  services: ServiceState;
}

const pluginReady = (plugins: readonly InstalledPlugin[], pluginId: string): Promise<boolean> => {
  const plugin = plugins.find(({ id }) => id === pluginId);
  if (!plugin) {
    return Promise.resolve(false);
  }
  return stat(plugin.main).then(
    (found) => found.isFile(),
    () => false,
  );
};

const isResult = (value: unknown): value is ConnectionTestResult =>
  typeof value === "object" && value !== null && "ok" in value && "message" in value;

export const createConnectionTester = ({
  chromeState,
  plugins,
  postiz,
  services,
}: ConnectionTestTools) => {
  const tools = () => ({
    chromeState,
    pluginReady: (pluginId: string) => pluginReady(plugins.read(), pluginId),
  });

  const test = async (input: ConnectionTestInput): Promise<ConnectionTestResult> => {
    switch (input.kind) {
      case "saved": {
        const target = savedTarget(input.id, services.read(), plugins.read(), postiz());
        return isResult(target) ? target : testConnection(target, tools());
      }
      case "draft": {
        const target = draftTarget(input.input, services.read());
        return isResult(target) ? target : testConnection(target, tools());
      }
      case "plugin": {
        if (!plugins.read().some(({ id }) => id === input.pluginId)) {
          return failed("config", "This plugin is not installed.");
        }
        return testConnection({ kind: "plugin", pluginId: input.pluginId }, tools());
      }
      case "postiz": {
        const saved = postiz();
        if (!input.input) {
          return saved
            ? testConnection({ address: saved.address, key: saved.key, kind: "postiz" }, tools())
            : failed("config", "Postiz is not connected.");
        }
        // A saved key goes only to the address it was saved for.
        const key =
          input.input.key.trim() || (saved?.address === input.input.address ? saved.key : "");
        return testConnection({ address: input.input.address, key, kind: "postiz" }, tools());
      }
    }
  };

  return {
    list: (): Listed[] => listConnections(services.read(), plugins.read(), postiz() !== undefined),
    test,
  };
};

export type ConnectionTester = ReturnType<typeof createConnectionTester>;

/** Testing is not a command, so an agent cannot add a service through this channel. */
export const registerConnectionHandlers = (tester: ConnectionTester): void => {
  ipcMain.handle(TEST_CONNECTION_CHANNEL, async (_event, input: unknown) => {
    const parsed = connectionTestInputSchema.safeParse(input);
    if (!parsed.success) {
      return failed("config", "The test request is not valid.");
    }
    try {
      return await tester.test(parsed.data);
    } catch {
      return failed("unexpected", "The test could not be run.");
    }
  });
};
