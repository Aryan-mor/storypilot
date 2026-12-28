import type { Problem } from "@packages/core/problem";
import type { Accounts } from "@packages/protocol/accounts";

export type { Accounts } from "@packages/protocol/accounts";

/** Not a command, so that an agent cannot change which Google accounts StoryPilot uses. */
export interface AccountsApi {
  read: () => Promise<Accounts>;
  save: (accounts: string[]) => Promise<Problem | { accounts: Accounts; ok: true }>;
}
