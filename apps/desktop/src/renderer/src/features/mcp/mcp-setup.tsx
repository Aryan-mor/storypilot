import { useState } from "react";
import { Button } from "@packages/ui/components/button";
import type { SetupKind } from "../../../../shared/mcp";

interface McpSetupProps {
  isBusy: boolean;
  onRenew: () => Promise<void>;
}

const NOTES = {
  claudeCode: "Copied. Paste it in a terminal and press Enter.",
  json: "Copied. Paste it in the MCP settings of your agent.",
  renewed: "The old key no longer works. Set up your agents again.",
} as const;

/** Copies what an agent needs to connect. The key itself is never shown. */
export const McpSetup = ({ isBusy, onRenew }: McpSetupProps) => {
  const [note, setNote] = useState<keyof typeof NOTES>();

  const copy = async (kind: SetupKind): Promise<void> => {
    await window.storypilot.mcp.copySetup(kind);
    setNote(kind);
  };

  const renew = async (): Promise<void> => {
    await onRenew();
    setNote("renewed");
  };

  return (
    <>
      <p className="text-sm text-pretty">
        On while StoryPilot is open. Copy the setup to your agent:
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={isBusy}
          onClick={() => {
            void copy("claudeCode");
          }}
          variant="outline"
        >
          Copy for Claude Code
        </Button>
        <Button
          disabled={isBusy}
          onClick={() => {
            void copy("json");
          }}
          variant="outline"
        >
          Copy for other agents
        </Button>
        <Button
          disabled={isBusy}
          onClick={() => {
            void renew();
          }}
          variant="ghost"
        >
          New key
        </Button>
      </div>
      <p className="text-sm text-pretty" role="status">
        {note ? NOTES[note] : null}
      </p>
      <p className="text-sm text-pretty text-muted-foreground">
        The copied text contains a key, so keep it private. An agent can also delete projects, and
        StoryPilot does not ask you first.
      </p>
    </>
  );
};
