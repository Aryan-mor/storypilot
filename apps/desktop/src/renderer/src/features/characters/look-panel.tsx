import type { MenuAction } from "@/components/action-menu";
import { ConfirmForm } from "@/components/confirm-form";
import { DeleteDialog } from "@/components/delete-dialog";
import { FormDialog } from "@/components/form-dialog";
import { TextForm } from "@/components/text-form";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { LOOK_FIELDS } from "./character-fields";
import { SheetPanel } from "./sheet-panel";

type Character = CommandOutput<"characters.create">;

interface LookPanelProps {
  character: Character;
  isBusy: boolean;
  /** Scripts use the first look, so it stays. */
  isFirst: boolean;
  look: Character["looks"][number];
  onChanged: () => Promise<void>;
}

/** One look of a character with its outfit sheet. */
export const LookPanel = ({ character, isBusy, isFirst, look, onChanged }: LookPanelProps) => {
  const { id, isOutdated, name, onlyIn, outfit } = look;

  const edit: MenuAction = {
    dialog: (control) => (
      <FormDialog
        control={control}
        description="After a new outfit, its sheet needs your approval again."
        title="Edit look"
      >
        {(finish) => (
          <TextForm
            fields={LOOK_FIELDS}
            firstText={{ name, outfit }}
            onSubmit={async (text) => {
              const result = await window.storypilot.run("looks.update", { ...text, id });
              await onChanged();
              return finish(problemOf(result));
            }}
            submitText="Save"
          />
        )}
      </FormDialog>
    ),
    label: "Edit",
  };

  const share: MenuAction = {
    dialog: (control) => (
      <FormDialog
        control={control}
        description="Now only its own story can use this look. Afterwards all stories can, and it stays when that story is deleted."
        title={`Use ${name} in all stories`}
      >
        {(finish) => (
          <ConfirmForm
            buttonText="Use in all stories"
            onSubmit={async () => {
              const result = await window.storypilot.run("looks.share", { id });
              await onChanged();
              return finish(problemOf(result));
            }}
          />
        )}
      </FormDialog>
    ),
    label: "Use in all stories",
  };

  const remove: MenuAction = {
    dialog: (control) => (
      <DeleteDialog
        control={control}
        description="You cannot undo this. The picture file stays on this computer."
        name={name}
        onDelete={async () => {
          const result = await window.storypilot.run("looks.delete", { id });
          await onChanged();
          return problemOf(result);
        }}
      />
    ),
    isDestructive: true,
    label: "Delete",
  };

  return (
    <SheetPanel
      actions={[edit, ...(onlyIn ? [share] : []), ...(isFirst ? [] : [remove])]}
      description={outfit}
      isBusy={isBusy}
      onChanged={onChanged}
      onlyIn={onlyIn}
      outdated={
        isOutdated
          ? "This shows the person from before the new identity sheet. Approve that sheet, then make this one again."
          : ""
      }
      saved={look}
      sheet={{ kind: "outfit", lookId: id }}
      subject={character.name}
      title={name}
      waitingFor={character.approvedAt ? undefined : "Approve the identity sheet first."}
    />
  );
};
