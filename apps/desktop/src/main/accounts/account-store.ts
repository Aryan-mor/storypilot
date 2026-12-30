import { app } from "electron";
import { readFileSync } from "node:fs";
import path from "node:path";
import { accountsSchema, type Accounts } from "../../shared/accounts";
import { writeJsonFile } from "../json-file";

/** A function, because the folder of the app is only known once it runs. */
const accountsFile = (): string => path.join(app.getPath("userData"), "google-accounts.json");

const isMissingFile = (error: unknown): boolean =>
  error instanceof Error && "code" in error && error.code === "ENOENT";

/**
 * Read at once, so that each job gets the list as it is now. A file that cannot be read stops the
 * job, because without the list every account is allowed.
 */
export const readAccounts = (): Accounts => {
  try {
    return accountsSchema.parse(JSON.parse(readFileSync(accountsFile(), "utf8")));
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
  writeJsonFile(accountsFile(), accounts);
};
