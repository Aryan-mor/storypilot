import { BrowserWindow } from "electron";
import type { Broadcasts } from "../shared/broadcasts";

export const sendToWindows = <Channel extends keyof Broadcasts>(
  channel: Channel,
  value: Broadcasts[Channel],
): void => {
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send(channel, value);
  }
};
