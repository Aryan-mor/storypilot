import type { MenuAction } from "@/components/action-menu";
import { DeleteDialog } from "@/components/delete-dialog";
import { FormDialog } from "@/components/form-dialog";
import { TextForm } from "@/components/text-form";
import { problemOf } from "@/lib/command-result";
import type { CommandOutput } from "@packages/core/commands";
import { CHANGED_PLACE_FIELDS, PLACE_FIELDS } from "./place-fields";

export type Place = CommandOutput<"places.create">;

/** What the user can do with a place, apart from its picture. */
export const placeActions = (
  { changedFrom, description, id, name }: Place,
  onChanged: () => Promise<void>,
  onDeleted: () => Promise<void> = onChanged,
): [edit: MenuAction, addChanged: MenuAction, remove: MenuAction] => [
  {
    dialog: (control) => (
      <FormDialog
        control={control}
        description="After a new description, the picture needs your approval again. An episode keeps the picture that its shots show."
        title="Edit place"
      >
        {(finish) => (
          <TextForm
            fields={changedFrom ? CHANGED_PLACE_FIELDS : PLACE_FIELDS}
            firstText={{ description, name }}
            onSubmit={async (text) => {
              const result = await window.storypilot.run("places.update", { ...text, id });
              await onChanged();
              return finish(problemOf(result));
            }}
            submitText="Save"
          />
        )}
      </FormDialog>
    ),
    label: "Edit",
  },
  {
    dialog: (control) => (
      <FormDialog
        control={control}
        description="The same place after something changed there for good, such as a fire. It is drawn from the picture of this one."
        title={`After a change in ${name}`}
      >
        {(finish) => (
          <TextForm
            fields={CHANGED_PLACE_FIELDS}
            firstText={{ description: "", name: "" }}
            onSubmit={async (text) => {
              const input = { ...text, changedFromId: id };
              const result = await window.storypilot.run("places.create", input);
              await onChanged();
              return finish(problemOf(result));
            }}
            submitText="Add place"
          />
        )}
      </FormDialog>
    ),
    label: "Add changed place",
  },
  {
    dialog: (control) => (
      <DeleteDialog
        control={control}
        description="You cannot undo this. The place is deleted from the library and from every project. The picture file stays on this computer."
        name={name}
        onDelete={async () => {
          const result = await window.storypilot.run("places.delete", { id });
          await (result.ok ? onDeleted() : onChanged());
          return problemOf(result);
        }}
      />
    ),
    isDestructive: true,
    label: "Delete",
  },
];
