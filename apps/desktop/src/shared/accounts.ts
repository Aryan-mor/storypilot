import type { z } from "zod";
import type { Problem } from "@packages/core/problem";
import type { accountsSchema } from "@packages/protocol/accounts";

export type Accounts = z.output<typeof accountsSchema>;

/** Not a command, so that an agent cannot change which Google accounts StoryPilot uses. */
export interface AccountsApi {
  read: () => Promise<Accounts>;
  save: (accounts: string[]) => Promise<Problem | { accounts: Accounts; ok: true }>;
}
