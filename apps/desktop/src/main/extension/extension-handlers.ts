import { ipcMain } from "electron";
import type { ExtensionLink } from "@packages/bridge/extension-link/extension-link";
import type { ExtensionStatus } from "../../shared/extension";
import {
  EXTENSION_STATUS_CHANNEL,
  READ_EXTENSION_CHANNEL,
  START_PAIRING_CHANNEL,
  UNPAIR_EXTENSION_CHANNEL,
} from "../../shared/extension-channels";
import { sendToWindows } from "../send-to-windows";

export const showExtensionStatus = (status: ExtensionStatus): void => {
  sendToWindows(EXTENSION_STATUS_CHANNEL, status);
};

export const registerExtensionHandlers = (link: ExtensionLink): void => {
  ipcMain.handle(READ_EXTENSION_CHANNEL, link.status);
  ipcMain.handle(START_PAIRING_CHANNEL, link.startPairing);
  ipcMain.handle(UNPAIR_EXTENSION_CHANNEL, link.unpair);
};
