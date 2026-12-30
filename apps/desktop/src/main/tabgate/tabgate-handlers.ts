import { app, ipcMain, shell } from "electron";
import { attempt } from "@packages/core/problem";
import type { ServiceStore } from "@packages/services/settings";
import type { TabgateState } from "../../shared/tabgate";
import {
  CANCEL_TABGATE_CONNECT_CHANNEL,
  CONNECT_TABGATE_CHANNEL,
  DISCONNECT_TABGATE_CHANNEL,
  OPEN_TABGATE_CHANNEL,
  READ_TABGATE_CHANNEL,
  SAVE_TABGATE_CHANNEL,
  TABGATE_STATE_CHANNEL,
  TAKE_TABGATE_NOTICE_CHANNEL,
} from "../../shared/tabgate-channels";
import { sendToWindows } from "../send-to-windows";
import { takeMovedNotice } from "./moved-notice";
import { openTabgate } from "./open-target";
import type { TabgateLink } from "./tabgate-link";

export const showTabgateState = (state: TabgateState): void => {
  sendToWindows(TABGATE_STATE_CHANNEL, state);
};

/** The installer of tabgate registers its address. */
export const isTabgateRegistered = (): boolean =>
  app.getApplicationNameForProtocol("tabgate://") !== "";

export const registerTabgateHandlers = (link: TabgateLink, services: () => ServiceStore): void => {
  ipcMain.handle(READ_TABGATE_CHANNEL, link.read);
  ipcMain.handle(CONNECT_TABGATE_CHANNEL, link.connect);
  ipcMain.handle(CANCEL_TABGATE_CONNECT_CHANNEL, link.cancelConnect);
  ipcMain.handle(DISCONNECT_TABGATE_CHANNEL, link.disconnect);
  ipcMain.handle(SAVE_TABGATE_CHANNEL, (_event, input: unknown) => link.save(input));
  ipcMain.handle(OPEN_TABGATE_CHANNEL, (_event, target: unknown) =>
    attempt(() =>
      openTabgate(target, {
        isRegistered: isTabgateRegistered,
        openExternal: (address) => shell.openExternal(address),
      }),
    ),
  );
  ipcMain.handle(TAKE_TABGATE_NOTICE_CHANNEL, () =>
    takeMovedNotice(app.getPath("userData"), services()),
  );
};
