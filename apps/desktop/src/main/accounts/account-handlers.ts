import { ipcMain } from "electron";
import { attempt } from "@packages/core/problem";
import { accountsSchema } from "@packages/protocol/accounts";
import { READ_ACCOUNTS_CHANNEL, SAVE_ACCOUNTS_CHANNEL } from "../../shared/account-channels";
import { readAccounts, writeAccounts } from "./account-store";

/** An unreadable list is shown as empty, so the user can save a new one. */
const shownAccounts = () => {
  try {
    return readAccounts();
  } catch {
    return [];
  }
};

export const registerAccountHandlers = (): void => {
  ipcMain.handle(READ_ACCOUNTS_CHANNEL, shownAccounts);
  ipcMain.handle(SAVE_ACCOUNTS_CHANNEL, (_event, input: unknown) =>
    attempt(() => {
      const parsed = accountsSchema.safeParse(input);
      if (!parsed.success) {
        return { ok: false as const, problem: "Write one email address per line, five at most." };
      }
      writeAccounts(parsed.data);
      return { accounts: parsed.data, ok: true as const };
    }),
  );
};
