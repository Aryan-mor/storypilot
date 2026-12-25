import { Check } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@packages/ui/components/tabs";
import { firstOpenStep, isDone, STEP_IDS, type Step, type StepId } from "./episode-steps";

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
  steps: readonly Step[];
}

/** Opens at the first step that needs the user and then stays where the user is. */
export const EpisodeTabs = ({ contents, steps }: EpisodeTabsProps) => {
  const [first] = useState(() => firstOpenStep(steps));

  return (
    <Tabs className="gap-4" defaultValue={first}>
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
