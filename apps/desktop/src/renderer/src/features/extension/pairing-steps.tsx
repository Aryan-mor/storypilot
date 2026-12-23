import { useEffect, useState } from "react";
import { Button } from "@packages/ui/components/button";
import type { PairingCode } from "../../../../shared/extension";

interface PairingStepsProps {
  label: string;
}

const timeOf = (moment: number): string =>
  new Date(moment).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** Shows a code that the user types in the extension. */
export const PairingSteps = ({ label }: PairingStepsProps) => {
  const [pairing, setPairing] = useState<PairingCode>();

  useEffect(() => {
    if (!pairing) {
      return undefined;
    }
    const timer = setTimeout(() => {
      setPairing(undefined);
    }, pairing.expiresAt - Date.now());
    return () => {
      clearTimeout(timer);
    };
  }, [pairing]);

  const start = async (): Promise<void> => {
    setPairing(await window.storypilot.extension.startPairing());
  };

  if (!pairing) {
    return (
      <Button
        onClick={() => {
          void start();
        }}
        variant="outline"
      >
        {label}
      </Button>
    );
  }
  return (
    <div className="space-y-2" role="status">
      <p className="font-mono text-3xl tracking-[0.25em] tabular-nums select-all">{pairing.code}</p>
      <p className="text-sm text-pretty text-muted-foreground">
        Click the StoryPilot icon in Chrome and type this code. It works once, until{" "}
        {timeOf(pairing.expiresAt)}.
      </p>
      <Button
        onClick={() => {
          void start();
        }}
        size="sm"
        variant="ghost"
      >
        New code
      </Button>
    </div>
  );
};
