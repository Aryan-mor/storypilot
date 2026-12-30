import type { ReactNode } from "react";
import { LocalVideoCard } from "@/features/local-video/local-video-card";
import { McpCard } from "@/features/mcp/mcp-card";
import { PictureCard } from "@/features/pictures/picture-card";
import { PlannedCard } from "@/features/planned/planned-card";
import { ChoicesCard } from "@/features/services/choices-card";
import { ServicesCard } from "@/features/services/services-card";
import { TabgateCard } from "@/features/tabgate/tabgate-card";
import { VoiceCard } from "@/features/voice/voice-card";
import { PageHeader } from "@/layout/page-header";
import { CONNECTIONS } from "@/sections";
import type { CommandOutput } from "@packages/core/commands";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@packages/ui/components/tabs";
import type { LocalVideoState } from "../../../../shared/local-video";
import type { McpStatus } from "../../../../shared/mcp";
import type { PictureState } from "../../../../shared/pictures";
import type { ServicesView } from "../../../../shared/services";
import type { TabgateState } from "../../../../shared/tabgate";

interface ConnectionsPageProps {
  localVideoState: LocalVideoState;
  mcpStatus: McpStatus;
  pictureState: PictureState;
  onChanged: () => Promise<void>;
  services: ServicesView;
  stories: CommandOutput<"stories.list">;
  tabgateState: TabgateState;
}

/** Kept while hidden, so half-typed text and the state of a card survive a change of tab. */
const Panel = ({ children, value }: { children: ReactNode; value: string }) => (
  <TabsContent className="space-y-6 data-[state=inactive]:hidden" forceMount value={value}>
    {children}
  </TabsContent>
);

export const ConnectionsPage = ({
  localVideoState,
  mcpStatus,
  onChanged,
  pictureState,
  services,
  stories,
  tabgateState,
}: ConnectionsPageProps) => (
  <>
    <PageHeader summary={CONNECTIONS.summary} title={CONNECTIONS.title} />
    <Tabs className="gap-4" defaultValue="services">
      <TabsList>
        <TabsTrigger className="px-4" value="services">
          Services
        </TabsTrigger>
        <TabsTrigger className="px-4" value="agents">
          Agents
        </TabsTrigger>
      </TabsList>
      <Panel value="services">
        <TabgateCard savedState={tabgateState} />
        <LocalVideoCard savedState={localVideoState} />
        <ServicesCard onChanged={onChanged} view={services} />
        <ChoicesCard onChanged={onChanged} view={services} />
        <PictureCard savedState={pictureState} stories={stories} />
        {services.choices.voice ? <VoiceCard /> : null}
      </Panel>
      <Panel value="agents">
        <McpCard savedStatus={mcpStatus} />
        <PlannedCard plans={CONNECTIONS.plans} title="Not built yet. You will also be able to:" />
      </Panel>
    </Tabs>
  </>
);
