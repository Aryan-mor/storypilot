import { app, ipcMain, shell } from "electron";
import { OPEN_REPOSITORY_CHANNEL, READ_VERSION_CHANNEL, REPOSITORY_URL } from "../../shared/about";

export const registerAboutHandlers = (): void => {
  ipcMain.handle(READ_VERSION_CHANNEL, () => app.getVersion());
  // The window may not leave the app, and the UI passes no address.
  ipcMain.handle(OPEN_REPOSITORY_CHANNEL, () => shell.openExternal(REPOSITORY_URL));
};
