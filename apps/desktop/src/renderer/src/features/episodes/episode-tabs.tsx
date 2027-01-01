import {
  CircleCheck,
  Clapperboard,
  FileText,
  Images,
  LayoutPanelTop,
  MapPin,
  Mic,
  Send,
  UsersRound,
  Video,
  type LucideIcon,
} from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@packages/ui/components/tabs";
import { isDone, STEP_IDS, type Step, type StepId } from "./episode-steps";

const ICONS = {
  characters: UsersRound,
  places: MapPin,
  publish: Send,
  scenes: LayoutPanelTop,
  script: FileText,
  shots: Images,
  takes: Video,
  video: Clapperboard,
  voice: Mic,
} as const satisfies Record<StepId, LucideIcon>;

const StepIcon = ({ step }: { step: Step }) => {
  if (isDone(step)) {
    return <CircleCheck aria-label="Done" className="text-emerald-600 dark:text-emerald-400" />;
  }
  const Icon = ICONS[step.id];
  return <Icon aria-hidden />;
};

const StepCount = ({ step }: { step: Step }) =>
  step.total > 0 && !isDone(step) ? (
    <span className="rounded-full bg-muted px-1.5 text-[0.7rem] text-muted-foreground tabular-nums">
      {step.done}/{step.total}
    </span>
  ) : null;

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
    <Tabs className="gap-6" onValueChange={change} value={current}>
      <TabsList className="h-auto w-full flex-wrap justify-start gap-1 border bg-card p-1 shadow-panel">
        {steps.map((step) => (
          <TabsTrigger
            className="relative h-9 flex-none border-0 px-3 data-[state=active]:bg-transparent data-[state=active]:shadow-none dark:data-[state=active]:bg-transparent"
            key={step.id}
            value={step.id}
          >
            {step.id === current ? (
              <motion.span
                aria-hidden
                className="absolute inset-0 rounded-md bg-accent"
                layoutId="episode-step"
                transition={{ bounce: 0.15, duration: 0.3, type: "spring" }}
              />
            ) : null}
            <span className="relative flex items-center gap-1.5">
              <StepIcon step={step} />
              {step.title}
              <StepCount step={step} />
            </span>
          </TabsTrigger>
        ))}
      </TabsList>
      {steps.map(({ id }) => (
        // Kept while hidden, so half-typed text and messages survive a change of tab.
        <TabsContent className="data-[state=inactive]:hidden" forceMount key={id} value={id}>
          {contents[id]}
        </TabsContent>
      ))}
    </Tabs>
  );
};
