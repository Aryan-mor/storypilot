import { AccountsCard } from "@/features/accounts/accounts-card";
import { ExtensionCard } from "@/features/extension/extension-card";
import { LocalApiCard } from "@/features/local-api/local-api-card";
import { PageHeader } from "@/layout/page-header";
import { CHROME } from "@/sections";
import type { Accounts } from "../../../../shared/accounts";
import type { ExtensionStatus } from "../../../../shared/extension";
import type { LocalApiState } from "../../../../shared/local-api";

interface ChromePageProps {
  accounts: Accounts;
  extensionStatus: ExtensionStatus;
  localApiState: LocalApiState;
}

export const ChromePage = ({ accounts, extensionStatus, localApiState }: ChromePageProps) => (
  <>
    <PageHeader summary={CHROME.summary} title={CHROME.title} />
    <div className="space-y-6">
      <ExtensionCard savedStatus={extensionStatus} />
      <AccountsCard saved={accounts} />
      <LocalApiCard savedState={localApiState} />
    </div>
  </>
);
