import { accountsSchema, type Accounts } from "@packages/protocol/accounts";
import { readJsonFile, writeJsonFile } from "./json-file";

/** The Google accounts a host may use, kept in a file. An empty list allows every account. */
export interface AccountsFile {
  /** A file that cannot be read stops the job, because without the list every account is allowed. */
  read: () => Accounts;
  write: (accounts: Accounts) => void;
}

/** `unreadable` tells the user of the host how to save the list again. */
export const createAccountsFile = (file: string, unreadable: string): AccountsFile => ({
  read: () => {
    try {
      return readJsonFile(file, accountsSchema) ?? [];
    } catch (error) {
      throw new Error(unreadable, { cause: error });
    }
  },
  write: (accounts) => {
    writeJsonFile(file, accounts);
  },
});
