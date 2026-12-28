import { AccountsCard } from "@/features/accounts/accounts-card";
import { ExtensionCard } from "@/features/extension/extension-card";
import { LocalApiCard } from "@/features/local-api/local-api-card";
import { McpCard } from "@/features/mcp/mcp-card";
import { PictureCard } from "@/features/pictures/picture-card";
import { PlannedCard } from "@/features/planned/planned-card";
import { ChoicesCard } from "@/features/services/choices-card";
import { ServicesCard } from "@/features/services/services-card";
import { VoiceCard } from "@/features/voice/voice-card";
import { PageHeader } from "@/layout/page-header";
import { CONNECTIONS } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import type { Accounts } from "../../../../shared/accounts";
import type { ExtensionStatus } from "../../../../shared/extension";
import type { LocalApiState } from "../../../../shared/local-api";
import type { McpStatus } from "../../../../shared/mcp";
import type { PictureState } from "../../../../shared/pictures";
import type { ServicesView } from "../../../../shared/services";

interface ConnectionsPageProps {
  accounts: Accounts;
  extensionStatus: ExtensionStatus;
  localApiState: LocalApiState;
  mcpStatus: McpStatus;
  pictureState: PictureState;
  onChanged: () => Promise<void>;
  services: ServicesView;
  stories: CommandOutput<"stories.list">;
}

export const ConnectionsPage = ({
  accounts,
  extensionStatus,
  localApiState,
  mcpStatus,
  onChanged,
  pictureState,
  services,
  stories,
}: ConnectionsPageProps) => (
  <>
    <PageHeader summary={CONNECTIONS.summary} title={CONNECTIONS.title} />
    <div className="space-y-6">
      <ExtensionCard savedStatus={extensionStatus} />
      <AccountsCard saved={accounts} />
      <ServicesCard onChanged={onChanged} view={services} />
      <ChoicesCard onChanged={onChanged} view={services} />
      <PictureCard savedState={pictureState} stories={stories} />
      {services.choices.voice ? <VoiceCard /> : null}
      <McpCard savedStatus={mcpStatus} />
      <LocalApiCard savedState={localApiState} />
      <PlannedCard plans={CONNECTIONS.plans} title="Not built yet. You will also be able to:" />
    </div>
  </>
);
