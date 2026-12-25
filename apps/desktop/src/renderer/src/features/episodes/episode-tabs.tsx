import { Check } from "lucide-react";
import type { ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@packages/ui/components/tabs";
import { isDone, STEP_IDS, type Step, type StepId } from "./episode-steps";

const StepMark = ({ step }: { step: Step }) => {
  if (isDone(step)) {
    return <Check aria-label="Done" />;
  }
  return step.total > 0 ? (
    <span className="text-xs text-muted-foreground tabular-nums">
      {step.done}/{step.total}
    </span>
  ) : null;
};

interface EpisodeTabsProps {
  contents: Record<StepId, ReactNode>;
  current: StepId;
  onChange: (id: StepId) => void;
  steps: readonly Step[];
}

export const EpisodeTabs = ({ contents, current, onChange, steps }: EpisodeTabsProps) => {
  const change = (value: string): void => {
    const next = STEP_IDS.find((id) => id === value);
    if (next) {
      onChange(next);
    }
  };

  return (
    <Tabs className="gap-4" onValueChange={change} value={current}>
      <TabsList>
        {steps.map((step) => (
          <TabsTrigger className="px-4" key={step.id} value={step.id}>
            {step.title}
            <StepMark step={step} />
          </TabsTrigger>
        ))}
      </TabsList>
      {STEP_IDS.map((id) => (
        // Kept while hidden, so half-typed text and messages survive a change of tab.
        <TabsContent className="data-[state=inactive]:hidden" forceMount key={id} value={id}>
          {contents[id]}
        </TabsContent>
      ))}
    </Tabs>
  );
};
