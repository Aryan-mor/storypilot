import { mkdirSync } from "node:fs";
import path from "node:path";
import { createAccountsFile, type AccountsFile } from "@packages/bridge/accounts-file";
import { openApiLink, type ApiLink } from "@packages/bridge/api/api-link";
import { createConversationFile } from "@packages/bridge/api/conversation-file";
import { createFlowProjectFile } from "@packages/bridge/api/flow-project-file";
import { createChromeJobs } from "@packages/bridge/extension-link/chrome-jobs";
import {
  openExtensionLink,
  type ExtensionLink,
} from "@packages/bridge/extension-link/extension-link";
import type { PairingStore } from "@packages/bridge/extension-link/pairing";
import type { TokenStore } from "@packages/bridge/token";
import { createWarningFile } from "@packages/bridge/warnings/warning-file";
import { createWarningLock, type WarningLock } from "@packages/bridge/warnings/warning-lock";
import type { Report } from "./console/report";

export const HOST_NAME = "tabgate";

export interface BridgeOptions {
  apiPort: number;
  extensionPort: number;
  /** Where everything but the secrets is kept. */
  folder: string;
  pairingStore: PairingStore;
  report?: Report | undefined;
  tokenStore: TokenStore;
}

export interface Bridge {
  accounts: AccountsFile;
  api: ApiLink;
  /** Keeps the keys, so that programs and the extension still fit after the next start. */
  close: () => Promise<void>;
  extension: ExtensionLink;
  warnings: WarningLock;
}

/** Starts the door for the extension and the one for programs. Rejects when one cannot open. */
export const openBridge = async ({
  apiPort,
  extensionPort,
  folder,
  pairingStore,
  report,
  tokenStore,
}: BridgeOptions): Promise<Bridge> => {
  mkdirSync(folder, { recursive: true });
  const file = (name: string): string => path.join(folder, name);
  const accounts = createAccountsFile(
    file("google-accounts.json"),
    'The list of Google accounts cannot be read. Type "accounts" with the addresses to save it again.',
  );
  const warnings: WarningLock = createWarningLock(createWarningFile(file("warnings.json")), () => {
    report?.warnings(warnings);
  });
  const chrome = createChromeJobs(
    accounts.read,
    warnings,
    (site) => `type "unlock ${site}" where tabgate runs`,
  );

  // Before the API, so that a second tabgate stops here and makes no key.
  const extension = await openExtensionLink({
    hostName: HOST_NAME,
    onConnected: chrome.onConnected,
    onStatus: (next) => {
      report?.extension(next);
    },
    port: extensionPort,
    store: pairingStore,
  });
  const status = extension.status();
  if (status.state === "unavailable") {
    throw new Error(status.problem);
  }

  // Set once the API is open. No request can arrive before that.
  let showActivity = (): void => undefined;
  try {
    const api = await openApiLink({
      conversations: createConversationFile(file("api-conversations.json")),
      flowProject: createFlowProjectFile(file("api-flow-project.json")),
      hostName: HOST_NAME,
      jobs: chrome.api,
      onActivity: () => {
        showActivity();
      },
      port: apiPort,
      store: tokenStore,
    });
    const door = api.status().state === "on" ? api.status() : await api.turnOn();
    if (door.state === "unavailable") {
      await api.close();
      throw new Error(door.problem);
    }
    showActivity = () => {
      report?.activity(api.activity());
    };
    return {
      accounts,
      api,
      close: async () => {
        // Before the connection, so that the orders to stop still reach the extension.
        await api.close();
        extension.close();
      },
      extension,
      warnings,
    };
  } catch (error) {
    extension.close();
    throw error;
  }
};
