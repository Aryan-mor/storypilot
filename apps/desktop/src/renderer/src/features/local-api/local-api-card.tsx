import { useState } from "react";
import { DoorCard } from "@/components/door-card";
import { JobFailed } from "@/components/job-progress";
import { KeySetup, type SetupCopy } from "@/components/key-setup";
import { useLiveState } from "@/lib/use-live-state";
import { SITE_NAMES } from "@packages/bridge/warnings/warning-lock";
import type { LocalApiState } from "../../../../shared/local-api";
import { ApiWork } from "./api-work";

interface LocalApiCardProps {
  savedState: LocalApiState;
}

const COPIES: readonly SetupCopy[] = [
  {
    copy: () => window.storypilot.localApi.copySetup(),
    label: "Copy setup",
    note: "Copied. It has the address, the key and an example in Python.",
  },
];

export const LocalApiCard = ({ savedState }: LocalApiCardProps) => {
  const { activity, status, warnings } = useLiveState(savedState, window.storypilot.localApi);
  const [isBusy, setIsBusy] = useState(false);

  const change = async (action: () => Promise<void>): Promise<void> => {
    setIsBusy(true);
    await action();
    setIsBusy(false);
  };

  return (
    <DoorCard
      description="Your own programs can use Gemini and Flow in your Chrome, the way they use the OpenAI API."
      isBusy={isBusy}
      // Also while it is off: a warning stops the work of StoryPilot too.
      notice={warnings.map(({ problem, site }) => (
        <JobFailed
          isWarning
          key={site}
          onContinue={() => {
            void window.storypilot.localApi.unlockSite(site);
          }}
          problem={problem}
          site={SITE_NAMES[site]}
        />
      ))}
      onTurnOff={() => {
        void change(window.storypilot.localApi.turnOff);
      }}
      onTurnOn={() => {
        void change(window.storypilot.localApi.turnOn);
      }}
      status={status}
      title="Local API"
    >
      <KeySetup
        caveat="The copied text contains a key, so keep it private. Programs work in your own Google account, and Google may restrict an account that uses automation."
        copies={COPIES}
        intro="On while StoryPilot is open. Copy the setup for your program:"
        isBusy={isBusy}
        onRenew={() => change(window.storypilot.localApi.renewKey)}
        renewedNote="The old key no longer works. Copy the setup to your programs again."
      />
      <ApiWork activity={activity} />
    </DoorCard>
  );
};
