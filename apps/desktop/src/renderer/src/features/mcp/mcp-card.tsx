import { useState } from "react";
import { DoorCard } from "@/components/door-card";
import { KeySetup, type SetupCopy } from "@/components/key-setup";
import type { McpStatus } from "../../../../shared/mcp";

interface McpCardProps {
  savedStatus: McpStatus;
}

const COPIES: readonly SetupCopy[] = [
  {
    copy: () => window.storypilot.mcp.copySetup("claudeCode"),
    label: "Copy for Claude Code",
    note: "Copied. Paste it in a terminal and press Enter.",
  },
  {
    copy: () => window.storypilot.mcp.copySetup("json"),
    label: "Copy for other agents",
    note: "Copied. Paste it in the MCP settings of your agent.",
  },
];

export const McpCard = ({ savedStatus }: McpCardProps) => {
  const [status, setStatus] = useState(savedStatus);
  const [isBusy, setIsBusy] = useState(false);

  const change = async (action: () => Promise<McpStatus>): Promise<void> => {
    setIsBusy(true);
    setStatus(await action());
    setIsBusy(false);
  };

  return (
    <DoorCard
      description="Agents such as Claude Code can work with your projects through MCP."
      isBusy={isBusy}
      onTurnOff={() => {
        void change(window.storypilot.mcp.turnOff);
      }}
      onTurnOn={() => {
        void change(window.storypilot.mcp.turnOn);
      }}
      status={status}
      title="Your own agent"
    >
      <KeySetup
        caveat="The copied text contains a key, so keep it private. An agent can also delete projects, approve your pictures, scripts and recordings, spend your AI credits, and post to your channels. StoryPilot does not ask you first."
        copies={COPIES}
        intro="On while StoryPilot is open. Copy the setup to your agent:"
        isBusy={isBusy}
        onRenew={() => change(window.storypilot.mcp.renewToken)}
        renewedNote="The old key no longer works. Set up your agents again."
      />
    </DoorCard>
  );
};
