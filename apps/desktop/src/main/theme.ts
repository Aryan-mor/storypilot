import { ipcMain, nativeTheme, type BrowserWindow } from "electron";
import { themeSchema } from "../shared/theme";
import { SET_THEME_CHANNEL } from "../shared/window-api";
import { titleBarOverlay } from "./title-bar";

const IS_MAC = process.platform === "darwin";

/** The UI follows `prefers-color-scheme`, which Electron derives from `themeSource`. */
export const registerThemeHandler = (): void => {
  ipcMain.handle(SET_THEME_CHANNEL, (_event, theme: unknown) => {
    nativeTheme.themeSource = themeSchema.parse(theme);
  });
};

export const keepTitleBarInTheme = (window: BrowserWindow): void => {
  if (IS_MAC) {
    return;
  }
  const update = (): void => {
    window.setTitleBarOverlay(titleBarOverlay(nativeTheme.shouldUseDarkColors));
  };
  nativeTheme.on("updated", update);
  window.on("closed", () => {
    nativeTheme.off("updated", update);
  });
};
