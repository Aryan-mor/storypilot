import { findAll, waitFor } from "./dom";
import { PageProblem } from "./page-problem";

const TIMEOUT_MS = 10_000;
/** Google's own account button names the signed-in address in its label, on each of its sites. */
const ACCOUNT_BUTTON = '[aria-label*="Google Account"]';
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;

const readAccount = (): string | undefined =>
  findAll(ACCOUNT_BUTTON)
    .map(({ ariaLabel }) => EMAIL.exec(ariaLabel ?? "")?.[0].toLowerCase())
    .find((account) => account !== undefined);

/** Stops before anything is done when the page is not on one of the accounts the user allowed. */
export const checkAccount = async (
  site: string,
  allowed: readonly string[],
  signal: AbortSignal,
): Promise<void> => {
  if (allowed.length === 0) {
    return;
  }
  const account = await waitFor(readAccount, TIMEOUT_MS, signal);
  if (account === undefined) {
    throw new PageProblem(
      `StoryPilot could not see which Google account ${site} uses, so it did nothing. Sign in there, or remove your list of accounts in StoryPilot.`,
    );
  }
  if (!allowed.includes(account)) {
    throw new PageProblem(
      `${site} uses a Google account that is not in your list. Sign in to one of your accounts in Chrome, then try again.`,
      false,
      "wrongAccount",
    );
  }
};
