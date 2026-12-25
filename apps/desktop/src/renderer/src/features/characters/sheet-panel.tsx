import { useState } from "react";
import { ApprovalBadge } from "@/components/approval-badge";
import { ProblemText } from "@/components/problem-text";
import { RemakeDialog } from "@/components/remake-dialog";
import { ZoomablePicture } from "@/components/zoomable-picture";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import type { Problem } from "@packages/core/problem";
import type { SheetKind } from "@packages/db/characters/sheet-kinds";
import { Button } from "@packages/ui/components/button";

type Sheet = CommandOutput<"characters.create">["sheets"][number];

const TITLES = {
  identity: "Identity sheet",
  outfit: "Outfit sheet",
} as const satisfies Record<SheetKind, string>;

interface SheetPanelProps {
  characterId: string;
  characterName: string;
  isBusy: boolean;
  kind: SheetKind;
  onChanged: () => Promise<void>;
  sheet: Sheet | undefined;
  /** Why it cannot be made yet. */
  waitingFor?: string | undefined;
}

export const SheetPanel = ({
  characterId,
  characterName,
  isBusy,
  kind,
  onChanged,
  sheet,
  waitingFor,
}: SheetPanelProps) => {
  const [problem, setProblem] = useState("");
  const title = TITLES[kind];

  const finish = async (work: Promise<Problem | { ok: true }>): Promise<void> => {
    setProblem(problemOf(await work));
    await onChanged();
  };

  const remake = async (note: string): Promise<string> => {
    const work = window.storypilot.characters.startSheet({ characterId, kind, note });
    const nextProblem = problemOf(await work);
    await onChanged();
    return nextProblem;
  };

  return (
    <section aria-label={`${title} of ${characterName}`} className="space-y-3">
      <div className="flex min-h-6 items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{title}</h3>
        {sheet ? <ApprovalBadge approvedAt={sheet.approvedAt} /> : null}
      </div>
      <div className="flex aspect-video items-center justify-center overflow-hidden rounded-lg border bg-muted">
        {sheet ? (
          <ZoomablePicture
            description="The same person in every view, as described? Then you can approve it."
            key={sheet.picture}
            name={sheet.picture}
            title={`${title} of ${characterName}`}
          />
        ) : (
          <p className="p-4 text-center text-sm text-pretty text-muted-foreground">
            {waitingFor ?? "Not made yet."}
          </p>
        )}
      </div>
      <ProblemText problem={problem} />
      <div className="flex flex-wrap gap-2">
        {sheet && !sheet.approvedAt ? (
          <Button
            disabled={waitingFor !== undefined}
            onClick={() => {
              const { picture } = sheet;
              void finish(
                window.storypilot.characters.approveSheet({ characterId, kind, picture }),
              );
            }}
            size="sm"
          >
            Approve
          </Button>
        ) : null}
        {sheet ? (
          <RemakeDialog
            isBusy={isBusy}
            isDisabled={isBusy || waitingFor !== undefined}
            onSubmit={remake}
            title={`${title.toLowerCase()} of ${characterName}`}
          />
        ) : (
          <Button
            disabled={isBusy || waitingFor !== undefined}
            onClick={() => {
              void finish(window.storypilot.characters.startSheet({ characterId, kind }));
            }}
            size="sm"
            variant="outline"
          >
            Make in Flow
          </Button>
        )}
      </div>
    </section>
  );
};
