import { app } from "electron";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { accountsSchema } from "@packages/protocol/accounts";
import type { Accounts } from "../../shared/accounts";

const file = (): string => path.join(app.getPath("userData"), "google-accounts.json");

const isMissingFile = (error: unknown): boolean =>
  error instanceof Error && "code" in error && error.code === "ENOENT";

/**
 * Read at once, so that each order gets the list as it is now. A file that cannot be read stops the
 * job, because without the list every account would be allowed.
 */
export const readAccounts = (): Accounts => {
  try {
    return accountsSchema.parse(JSON.parse(readFileSync(file(), "utf8")));
  } catch (error) {
    if (isMissingFile(error)) {
      return [];
    }
    throw new Error(
      "The list of Google accounts cannot be read. Save it again under Connections.",
      {
        cause: error,
      },
    );
  }
};

export const writeAccounts = (accounts: Accounts): void => {
  writeFileSync(file(), JSON.stringify(accounts));
};
