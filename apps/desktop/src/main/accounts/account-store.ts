import { app } from "electron";
import path from "node:path";
import { createAccountsFile, type AccountsFile } from "@packages/bridge/accounts-file";
import type { Accounts } from "../../shared/accounts";

/** A function, because the folder of the app is only known once it runs. */
const accountsFile = (): AccountsFile =>
  createAccountsFile(
    path.join(app.getPath("userData"), "google-accounts.json"),
    "The list of Google accounts cannot be read. Save it again under Connections.",
  );

/** Read at once, so that each order gets the list as it is now. */
export const readAccounts = (): Accounts => accountsFile().read();

export const writeAccounts = (accounts: Accounts): void => {
  accountsFile().write(accounts);
};
