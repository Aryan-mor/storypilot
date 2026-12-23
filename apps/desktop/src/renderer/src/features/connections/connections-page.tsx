import { ExtensionCard } from "@/features/extension/extension-card";
import { McpCard } from "@/features/mcp/mcp-card";
import { PictureCard } from "@/features/pictures/picture-card";
import { PlannedCard } from "@/features/planned/planned-card";
import { VoiceCard } from "@/features/voice/voice-card";
import { PageHeader } from "@/layout/page-header";
import { CONNECTIONS } from "@/sections";
import type { ExtensionStatus } from "../../../../shared/extension";
import type { McpStatus } from "../../../../shared/mcp";
import type { PictureState } from "../../../../shared/pictures";
import type { VoiceDetails } from "../../../../shared/voice";

interface ConnectionsPageProps {
  extensionStatus: ExtensionStatus;
  mcpStatus: McpStatus;
  pictureState: PictureState;
  savedVoice: undefined | VoiceDetails;
}

export const ConnectionsPage = ({
  extensionStatus,
  mcpStatus,
  pictureState,
  savedVoice,
}: ConnectionsPageProps) => (
  <>
    <PageHeader summary={CONNECTIONS.summary} title={CONNECTIONS.title} />
    <div className="space-y-6">
      <ExtensionCard savedStatus={extensionStatus} />
      <PictureCard savedState={pictureState} />
      <VoiceCard savedVoice={savedVoice} />
      <McpCard savedStatus={mcpStatus} />
      <PlannedCard plans={CONNECTIONS.plans} title="Not built yet. You will also be able to:" />
    </div>
  </>
);
