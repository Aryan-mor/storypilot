import type { DialogControl } from "./dialog-control";
import { FormDialog } from "./form-dialog";
import { NameForm } from "./name-form";

interface RenameDialogProps {
  control: DialogControl;
  description: string;
  label: string;
  maxLength: number;
  name: string;
  /** Returns the problem, or an empty text when it worked. */
  onRename: (name: string) => Promise<string>;
  title: string;
}

export const RenameDialog = ({
  control,
  description,
  label,
  maxLength,
  name,
  onRename,
  title,
}: RenameDialogProps) => (
  <FormDialog control={control} description={description} title={title}>
    {(finish) => (
      <NameForm
        firstName={name}
        label={label}
        maxLength={maxLength}
        onSubmit={async (nextName) => finish(await onRename(nextName))}
        submitText="Rename"
      />
    )}
  </FormDialog>
);
