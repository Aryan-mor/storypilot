import { useState } from "react";
import { Button } from "@packages/ui/components/button";
import type { ConnectionTestInput, ConnectionTestResult } from "../../../../shared/connection-test";

interface TestConnectionProps {
  input: ConnectionTestInput;
}

/** A Test button and the result of the last check, without saving anything. */
export const TestConnection = ({ input }: TestConnectionProps) => {
  const [isTesting, setIsTesting] = useState(false);
  const [result, setResult] = useState<ConnectionTestResult>();

  const run = async (): Promise<void> => {
    setIsTesting(true);
    setResult(undefined);
    try {
      setResult(await window.storypilot.connections.test(input));
    } catch {
      setResult({ message: "The test could not be run.", ok: false, reason: "unexpected" });
    }
    setIsTesting(false);
  };

  return (
    <div className="flex min-w-0 flex-col items-end gap-1">
      <Button
        disabled={isTesting}
        onClick={() => {
          void run();
        }}
        size="sm"
        type="button"
        variant="outline"
      >
        {isTesting ? "Testing…" : "Test"}
      </Button>
      {result ? (
        <p
          className={`max-w-56 text-right text-xs break-words ${result.ok ? "text-muted-foreground" : "text-destructive"}`}
          role="status"
        >
          {result.message}
        </p>
      ) : null}
    </div>
  );
};
