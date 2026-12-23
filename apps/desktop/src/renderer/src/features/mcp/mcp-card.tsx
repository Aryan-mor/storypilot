import { useState } from "react";
import { Button } from "@packages/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@packages/ui/components/card";
import type { McpStatus } from "../../../../shared/mcp";
import { McpSetup } from "./mcp-setup";

interface McpCardProps {
  savedStatus: McpStatus;
}

export const McpCard = ({ savedStatus }: McpCardProps) => {
  const [status, setStatus] = useState(savedStatus);
  const [isBusy, setIsBusy] = useState(false);

  const change = async (action: () => Promise<McpStatus>): Promise<void> => {
    setIsBusy(true);
    setStatus(await action());
    setIsBusy(false);
  };

  const turnOn = (
    <Button
      disabled={isBusy}
      onClick={() => {
        void change(window.storypilot.mcp.turnOn);
      }}
      variant="outline"
    >
      {status.state === "off" ? "Turn on" : "Try again"}
    </Button>
  );

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Your own agent</CardTitle>
        <CardDescription>
          Agents such as Claude Code can work with your projects through MCP.
        </CardDescription>
        {status.state === "off" ? null : (
          <CardAction>
            <Button
              disabled={isBusy}
              onClick={() => {
                void change(window.storypilot.mcp.turnOff);
              }}
              size="sm"
              variant="ghost"
            >
              Turn off
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {status.state === "unavailable" ? (
          <p className="text-sm text-destructive" role="alert">
            {status.problem}
          </p>
        ) : null}
        {status.state === "on" ? (
          <McpSetup isBusy={isBusy} onRenew={() => change(window.storypilot.mcp.renewToken)} />
        ) : (
          turnOn
        )}
      </CardContent>
    </Card>
  );
};
