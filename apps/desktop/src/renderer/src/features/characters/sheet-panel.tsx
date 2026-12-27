import { useState } from "react";
import type { MenuAction } from "@/components/action-menu";
import { choosePictureDialog } from "@/components/choose-picture-dialog";
import { FormDialog } from "@/components/form-dialog";
import { FormDialogButton } from "@/components/form-dialog-button";
import { ProblemText } from "@/components/problem-text";
import { RemakeDialog } from "@/components/remake-dialog";
import { TitledPicture } from "@/components/titled-picture";
import { problemOf } from "@/lib/command-result";
import type { Problem } from "@packages/core/problem";
import { Button } from "@packages/ui/components/button";
import type { SheetInput } from "../../../../shared/characters";

const TITLES = {
  identity: "Identity sheet",
  outfit: "Outfit sheet",
} as const satisfies Record<SheetInput["kind"], string>;

interface SheetPanelProps {
  /** What the user can do with the look itself. */
  actions?: readonly MenuAction[];
  description?: string;
  isBusy: boolean;
  onChanged: () => Promise<void>;
  /** The title of the only story that can use the look. */
  onlyIn?: string | null;
  /** Why it has to be made again before it can be approved, or an empty text. */
  outdated?: string;
  saved: { approvedAt: Date | null; picture: string | null };
  sheet: SheetInput;
  /** Who it shows. */
  subject: string;
  title: string;
  /** Why it cannot be made yet. */
  waitingFor?: string | undefined;
}

export const SheetPanel = ({
  actions = [],
  description,
  isBusy,
  onChanged,
  onlyIn,
  outdated = "",
  saved: { approvedAt, picture },
  sheet,
  subject,
  title,
  waitingFor,
}: SheetPanelProps) => {
  const [problem, setProblem] = useState("");
  const sheetTitle = `${TITLES[sheet.kind]} of ${subject}`;
  const label = sheet.kind === "identity" ? sheetTitle : `${sheetTitle}: ${title}`;

  // Without a picture, the reason stands in its place.
  const note = outdated || (picture ? waitingFor : undefined);

  const run = async (work: Promise<Problem | { ok: true }>): Promise<string> => {
    const nextProblem = problemOf(await work);
    await onChanged();
    return nextProblem;
  };

  const finish = async (work: Promise<Problem | { ok: true }>): Promise<void> => {
    setProblem(await run(work));
  };

  const dialogName = label.charAt(0).toLowerCase() + label.slice(1);
  const isBlocked = isBusy || waitingFor !== undefined;
  const chooseDialog = choosePictureDialog({
    isBusy,
    name: dialogName,
    onChoose: (bytes) => run(window.storypilot.characters.chooseSheet({ bytes, sheet })),
    shape: "wide",
  });
  const choose: MenuAction = {
    dialog: (control) => <FormDialog control={control} {...chooseDialog} />,
    isDisabled: isBlocked,
    label: "Choose picture",
  };

  const remake: MenuAction = {
    dialog: (control) => (
      <RemakeDialog
        control={control}
        isBusy={isBusy}
        onSubmit={(note) => run(window.storypilot.characters.startSheet({ note, sheet }))}
        title={dialogName}
      />
    ),
    isDisabled: isBlocked,
    label: "Make again",
  };

  return (
    <section aria-label={label} className="flex flex-col gap-2">
      <div>
        <TitledPicture
          actions={picture ? [remake, choose, ...actions] : actions}
          approvedAt={approvedAt}
          emptyText={waitingFor ?? "Not made yet."}
          name={label}
          picture={picture}
          question="The same person in every view, as described? Then you can approve it."
          shape="wide"
          title={title}
        />
        {description ? (
          <p
            className="truncate text-left text-xs text-muted-foreground"
            dir="auto"
            title={description}
          >
            {description}
          </p>
        ) : null}
        {onlyIn ? (
          <p className="truncate text-left text-xs text-muted-foreground" title={onlyIn}>
            Only in <bdi>{onlyIn}</bdi>
          </p>
        ) : null}
      </div>
      {note ? <p className="text-xs text-pretty">{note}</p> : null}
      <ProblemText problem={problem} />
      {picture && !approvedAt ? (
        <Button
          className="mt-auto self-start"
          disabled={waitingFor !== undefined || outdated !== ""}
          onClick={() => {
            void finish(window.storypilot.characters.approveSheet({ picture, sheet }));
          }}
          size="sm"
          variant="outline"
        >
          Approve
        </Button>
      ) : null}
      {picture ? null : (
        <div className="mt-auto flex flex-wrap gap-2">
          <Button
            disabled={isBlocked}
            onClick={() => {
              void finish(window.storypilot.characters.startSheet({ sheet }));
            }}
            size="sm"
            variant="outline"
          >
            Make picture
          </Button>
          <FormDialogButton
            {...chooseDialog}
            buttonText="Choose"
            isDisabled={isBlocked}
            variant="ghost"
          />
        </div>
      )}
    </section>
  );
};
