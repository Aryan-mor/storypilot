import { Button } from "@packages/ui/components/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@packages/ui/components/card";
import type { ExtensionStatus } from "../../../../shared/extension";
import { PairingSteps } from "./pairing-steps";
import { useExtensionStatus } from "./use-extension-status";

interface ExtensionCardProps {
  savedStatus: ExtensionStatus;
}

const STATUS = {
  connected: "Connected.",
  offline: "Paired, but not connected. Open Chrome, and it connects within half a minute.",
  unpaired: "Not paired yet. Add the extension to Chrome first, then pair it here.",
} as const;

export const ExtensionCard = ({ savedStatus }: ExtensionCardProps) => {
  const status = useExtensionStatus(savedStatus);
  const isPaired = status.state === "connected" || status.state === "offline";

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Chrome extension</CardTitle>
        <CardDescription>
          It will work in your own Gemini and Flow tabs. Only the browser you pair can connect.
        </CardDescription>
        {isPaired ? (
          <CardAction>
            <Button
              onClick={() => {
                void window.storypilot.extension.unpair();
              }}
              size="sm"
              variant="ghost"
            >
              Remove pairing
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {status.state === "unavailable" ? (
          <p className="text-sm text-destructive" role="alert">
            {status.problem}
          </p>
        ) : (
          <p className="text-sm text-pretty" role="status">
            {STATUS[status.state]}
          </p>
        )}
        {status.state === "unpaired" ? <PairingSteps label="Pair extension" /> : null}
        {status.state === "offline" ? <PairingSteps label="Pair again" /> : null}
      </CardContent>
    </Card>
  );
};
