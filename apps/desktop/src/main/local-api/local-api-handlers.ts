import { clipboard, ipcMain } from "electron";
import { z } from "zod";
import type { ApiLink } from "@packages/bridge/api/api-link";
import { SITES, type Site, type WarningLock } from "@packages/bridge/warnings/warning-lock";
import type { LocalApiState } from "../../shared/local-api";
import {
  COPY_LOCAL_API_SETUP_CHANNEL,
  LOCAL_API_STATE_CHANNEL,
  READ_LOCAL_API_CHANNEL,
  RENEW_LOCAL_API_KEY_CHANNEL,
  STOP_LOCAL_API_CHANNEL,
  TURN_LOCAL_API_OFF_CHANNEL,
  TURN_LOCAL_API_ON_CHANNEL,
  UNLOCK_SITE_CHANNEL,
} from "../../shared/local-api-channels";
import { sendToWindows } from "../send-to-windows";

const siteSchema = z.enum(SITES);

interface LocalApiTools {
  link: ApiLink;
  unlockSite: (site: Site) => void;
  warnings: WarningLock;
}

/** Returns a function that sends the windows what the card shows. */
export const registerLocalApiHandlers = ({
  link,
  unlockSite,
  warnings,
}: LocalApiTools): (() => void) => {
  const read = (): LocalApiState => ({
    activity: link.activity(),
    status: link.status(),
    warnings: SITES.flatMap((site) => {
      const problem = warnings.read(site);
      return problem === undefined ? [] : [{ problem, site }];
    }),
  });

  const show = (): void => {
    sendToWindows(LOCAL_API_STATE_CHANNEL, read());
  };

  const change = (action: () => Promise<unknown>) => async (): Promise<void> => {
    await action();
    show();
  };

  ipcMain.handle(READ_LOCAL_API_CHANNEL, read);
  ipcMain.handle(RENEW_LOCAL_API_KEY_CHANNEL, change(link.renewToken));
  ipcMain.handle(TURN_LOCAL_API_OFF_CHANNEL, change(link.turnOff));
  ipcMain.handle(TURN_LOCAL_API_ON_CHANNEL, change(link.turnOn));
  ipcMain.handle(STOP_LOCAL_API_CHANNEL, link.stop);
  ipcMain.handle(UNLOCK_SITE_CHANNEL, (_event, site: unknown) => {
    unlockSite(siteSchema.parse(site));
    show();
  });
  ipcMain.handle(COPY_LOCAL_API_SETUP_CHANNEL, async () => {
    const text = link.setup();
    if (text === undefined) {
      throw new Error("The local API is off");
    }
    await clipboard.writeText(text);
  });

  return show;
};
