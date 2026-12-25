import { app, ipcMain } from "electron";
import path from "node:path";
import { createChatWriter } from "@packages/core/chat/chat-writer";
import { runCommand } from "@packages/core/commands";
import type { CoreContext } from "@packages/core/define-command";
import { createChromeJobs } from "@packages/core/extension-link/chrome-jobs";
import { openExtensionLink } from "@packages/core/extension-link/extension-link";
import { pairingSchema } from "@packages/core/extension-link/pairing";
import { createPictureMaker } from "@packages/core/pictures/picture-maker";
import { adoptOldPlaces } from "@packages/core/storyboard/adopt-places";
import { createPictureQueue, savedWarning } from "@packages/core/storyboard/picture-queue";
import { closeDatabase, openDatabase } from "@packages/db/database";
import { MCP_PORT } from "@packages/mcp/address";
import { openMcpLink } from "@packages/mcp/mcp-link";
import { tokenSchema } from "@packages/mcp/token";
import { APP_PORT } from "@packages/protocol/address";
import { DATA_CHANGED_CHANNEL, RUN_COMMAND_CHANNEL } from "../../shared/commands";
import { registerAccountHandlers } from "../accounts/account-handlers";
import { readAccounts } from "../accounts/account-store";
import { registerCharacterHandlers } from "../characters/character-handlers";
import { registerChatHandlers, showChatState } from "../chat/chat-handlers";
import { createEncryptedStore } from "../encrypted-store";
import { registerExtensionHandlers, showExtensionStatus } from "../extension/extension-handlers";
import { registerMcpHandlers } from "../mcp/mcp-handlers";
import { registerPictureHandlers, showPictureState } from "../pictures/picture-handlers";
import { registerPlaceHandlers } from "../places/place-handlers";
import { registerScriptHandlers } from "../scripts/script-handlers";
import { sendToWindows } from "../send-to-windows";
import { registerStoryboardHandlers, showQueueState } from "../storyboard/storyboard-handlers";

const MIGRATIONS = path.join(import.meta.dirname, "migrations");

/** Opens the database and the doors for the extension and for agents. All close when the app quits. */
export const startCore = async (): Promise<void> => {
  const db = openDatabase(path.join(app.getPath("userData"), "storypilot.db"), MIGRATIONS);
  adoptOldPlaces(db);
  const context: CoreContext = { db };
  ipcMain.handle(RUN_COMMAND_CHANNEL, (_event, name: unknown, input: unknown) =>
    runCommand(context, name, input),
  );

  const folder = path.join(app.getPath("userData"), "pictures");
  const chrome = createChromeJobs(readAccounts);
  registerAccountHandlers();
  const pictures = createPictureMaker({
    chrome,
    folder,
    onChange: showPictureState,
    warning: savedWarning(db),
  });
  registerPictureHandlers({ db, folder, pictures });
  registerCharacterHandlers({ db, folder, pictures });
  registerPlaceHandlers({ db, folder, pictures });
  const queue = createPictureQueue({ db, folder, onChange: showQueueState, pictures });
  registerStoryboardHandlers(db, queue);
  const chat = createChatWriter({ chrome, onChange: showChatState });
  registerChatHandlers(chat);
  registerScriptHandlers({ chat, db });

  const link = await openExtensionLink({
    onConnected: chrome.onConnected,
    onStatus: showExtensionStatus,
    port: APP_PORT,
    store: createEncryptedStore("extension-pairing.bin", pairingSchema),
  });
  registerExtensionHandlers(link);

  const mcp = await openMcpLink({
    context,
    onChange: () => {
      sendToWindows(DATA_CHANGED_CHANNEL, undefined);
    },
    port: MCP_PORT,
    store: createEncryptedStore("mcp-token.bin", tokenSchema),
    version: app.getVersion(),
  });
  registerMcpHandlers(mcp);

  app.on("will-quit", () => {
    // First, so closing the connection is not taken for a failed picture.
    queue.close();
    void mcp.close();
    link.close();
    closeDatabase(db);
  });
};
