import { z } from "zod";
import type { Problem } from "@packages/core/problem";

const MAX_ACCOUNTS = 5;

/** The addresses of the Google accounts that may be used, in the order to try them. */
export const accountsSchema = z
  .array(z.string().trim().toLowerCase().pipe(z.email()))
  .max(MAX_ACCOUNTS);
export type Accounts = z.infer<typeof accountsSchema>;

/** Not a command, so that an agent cannot change which Google accounts StoryPilot uses. */
export interface AccountsApi {
  read: () => Promise<Accounts>;
  save: (accounts: string[]) => Promise<Problem | { accounts: Accounts; ok: true }>;
}
