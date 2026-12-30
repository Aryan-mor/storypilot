import { BrowserWindow, clipboard, dialog, ipcMain } from "electron";
import { attempt } from "@packages/core/problem";
import type { EngineLink } from "@packages/local-video/engine-link";
import { readNewestLog } from "@packages/local-video/log-files";
import type { LocalVideoResult } from "../../shared/local-video";
import {
  CHOOSE_ENGINE_FOLDER_CHANNEL,
  COPY_ENGINE_LOG_CHANNEL,
  FORGET_ENGINE_FOLDER_CHANNEL,
  READ_LOCAL_VIDEO_CHANNEL,
} from "../../shared/local-video-channels";

const pickFolder = async (window: Electron.BrowserWindow): Promise<string | undefined> => {
  const { canceled, filePaths } = await dialog.showOpenDialog(window, {
    properties: ["openDirectory"],
    title: "Choose the folder of WanGP",
  });
  return canceled ? undefined : filePaths[0];
};

export const registerLocalVideoHandlers = (link: EngineLink, logs: string): void => {
  const result = async (): Promise<LocalVideoResult> => ({ ok: true, state: await link.read() });

  ipcMain.handle(READ_LOCAL_VIDEO_CHANNEL, link.read);
  ipcMain.handle(CHOOSE_ENGINE_FOLDER_CHANNEL, (event) =>
    attempt(async () => {
      const window = BrowserWindow.fromWebContents(event.sender);
      const folder = window ? await pickFolder(window) : undefined;
      return folder === undefined
        ? result()
        : { ok: true as const, state: await link.choose(folder) };
    }),
  );
  ipcMain.handle(FORGET_ENGINE_FOLDER_CHANNEL, () =>
    attempt(() => {
      link.forget();
      return result();
    }),
  );
  ipcMain.handle(COPY_ENGINE_LOG_CHANNEL, async () => {
    const text = await readNewestLog(logs);
    if (text) {
      await clipboard.writeText(text);
    }
    return text !== "";
  });
};
