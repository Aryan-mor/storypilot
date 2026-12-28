import { useState } from "react";
import { Button } from "@packages/ui/components/button";

export interface SetupCopy {
  copy: () => Promise<void>;
  label: string;
  /** Says what to do with what was copied. */
  note: string;
}

interface KeySetupProps {
  caveat: string;
  copies: readonly SetupCopy[];
  intro: string;
  isBusy: boolean;
  onRenew: () => Promise<void>;
  renewedNote: string;
}

/** Copies what another program needs to connect. The key itself is never shown. */
export const KeySetup = ({
  caveat,
  copies,
  intro,
  isBusy,
  onRenew,
  renewedNote,
}: KeySetupProps) => {
  const [note, setNote] = useState("");

  const run = async (action: () => Promise<void>, done: string): Promise<void> => {
    await action();
    setNote(done);
  };

  return (
    <>
      <p className="text-sm text-pretty">{intro}</p>
      <div className="flex flex-wrap gap-2">
        {copies.map(({ copy, label, note: copied }) => (
          <Button
            disabled={isBusy}
            key={label}
            onClick={() => {
              void run(copy, copied);
            }}
            variant="outline"
          >
            {label}
          </Button>
        ))}
        <Button
          disabled={isBusy}
          onClick={() => {
            void run(onRenew, renewedNote);
          }}
          variant="ghost"
        >
          New key
        </Button>
      </div>
      <p className="text-sm text-pretty" role="status">
        {note}
      </p>
      <p className="text-sm text-pretty text-muted-foreground">{caveat}</p>
    </>
  );
};
