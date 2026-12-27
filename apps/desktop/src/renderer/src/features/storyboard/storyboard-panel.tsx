import { useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { ProblemText } from "@/components/problem-text";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import type { Problem } from "@packages/core/problem";
import { Button } from "@packages/ui/components/button";
import type { QueueState } from "../../../../shared/storyboard";
import { PictureSection } from "./picture-section";

const PANELS = {
  place: {
    description:
      "Each place is drawn without people. A place that changed is drawn from the picture before it. You approve each picture.",
    title: "Places",
  },
  shot: {
    description:
      "Each shot is drawn from the character sheets and the picture of its place. You approve each picture.",
    title: "Shots",
  },
} as const;

interface StoryboardPanelProps {
  episodeId: string;
  isBusy: boolean;
  kind: "place" | "shot";
  onChanged: () => Promise<void>;
  onOpenScript: () => void;
  queue: QueueState;
  storyboard: CommandOutput<"storyboard.get">;
}

export const StoryboardPanel = ({
  episodeId,
  isBusy,
  kind,
  onChanged,
  onOpenScript,
  queue,
  storyboard,
}: StoryboardPanelProps) => {
  const [problem, setProblem] = useState("");
  const { description, title } = PANELS[kind];
  const items = kind === "place" ? storyboard.places : storyboard.shots;

  const run = async (work: Promise<Problem | { ok: true }>): Promise<string> => {
    const nextProblem = problemOf(await work);
    await onChanged();
    return nextProblem;
  };

  const finish = async (work: Promise<Problem | { ok: true }>): Promise<void> => {
    setProblem(await run(work));
  };

  return (
    <div className="space-y-4">
      <ProblemText problem={problem} />
      {items.length === 0 ? (
        <EmptyState
          action={
            <Button onClick={onOpenScript} size="sm" variant="outline">
              Go to the script
            </Button>
          }
        >
          Write the script first.
        </EmptyState>
      ) : (
        <PictureSection
          description={description}
          isBusy={isBusy}
          items={items}
          onApprove={(pictures) => {
            void finish(window.storypilot.storyboard.approve({ episodeId, pictures }));
          }}
          onChoose={(itemId, bytes) =>
            run(window.storypilot.storyboard.choose({ bytes, episodeId, itemId }))
          }
          onDraw={(itemId) => {
            void finish(window.storypilot.storyboard.draw({ episodeId, itemId }));
          }}
          onDrawMissing={() => {
            void finish(window.storypilot.storyboard.draw({ episodeId, kind }));
          }}
          onRemake={(itemId, note) =>
            run(window.storypilot.storyboard.draw({ episodeId, itemId, note }))
          }
          queue={queue}
          title={title}
        />
      )}
    </div>
  );
};
