#!/usr/bin/env node
import { API_PORT, apiUrl } from "@packages/bridge/api/address";
import { pairingSchema } from "@packages/bridge/extension-link/pairing";
import { tokenSchema } from "@packages/bridge/token";
import { APP_PORT } from "@packages/protocol/address";
import { describeExtension } from "./console/describe";
import { readCommands } from "./console/read-commands";
import { createReport } from "./console/report";
import { HELP, runCommand } from "./console/run-command";
import { dataFolder } from "./data-folder";
import { createKeychainStore } from "./keychain-store";
import { openBridge, type Bridge } from "./open-bridge";

const write = (text: string): void => {
  process.stdout.write(`${text}\n`);
};

const serve = (bridge: Bridge): void => {
  let closing: Promise<void> | undefined;
  const quit = (): void => {
    closing ??= bridge.close().finally(() => process.exit(0));
  };
  // SIGHUP also arrives when the window of the terminal is closed.
  for (const signal of ["SIGHUP", "SIGINT", "SIGTERM"]) {
    process.on(signal, quit);
  }

  write(`tabgate is running. Programs on this computer reach it at ${apiUrl(API_PORT)}`);
  write(describeExtension(bridge.extension.status()));
  const takesCommands = readCommands(process.stdin, {
    onEnd: quit,
    onLine: async (line) => {
      if (line.trim() === "quit") {
        quit();
        return;
      }
      await runCommand(line, bridge, write);
    },
  });
  write(takesCommands ? 'Type "help" for the commands.' : "No terminal, so no commands are read.");
};

const start = async (): Promise<void> => {
  const report = createReport(write);
  try {
    const bridge = await openBridge({
      apiPort: API_PORT,
      extensionPort: APP_PORT,
      folder: dataFolder(),
      pairingStore: createKeychainStore("extension-pairing", pairingSchema),
      report,
      tokenStore: createKeychainStore("api-key", tokenSchema),
    });
    serve(bridge);
    report.warnings(bridge.warnings);
  } catch (error) {
    write(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
};

if (process.argv.includes("--help")) {
  write(`Run tabgate, then type the commands into it.\n\n${HELP}`);
} else {
  void start();
}
