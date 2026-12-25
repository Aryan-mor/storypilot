import { useState } from "react";
import { Field } from "@/components/field";
import { FormDialog } from "@/components/form-dialog";
import { ProblemText } from "@/components/problem-text";
import { useSaving } from "@/lib/use-saving";
import { MAX_PICTURE_NOTE_LENGTH } from "@packages/core/pictures/picture-limits";
import { Button } from "@packages/ui/components/button";
import { Textarea } from "@packages/ui/components/textarea";

interface RemakeFormProps {
  isBusy: boolean;
  /** Returns the problem, or an empty text when the drawing started. */
  onSubmit: (note: string) => Promise<string>;
}

const RemakeForm = ({ isBusy, onSubmit }: RemakeFormProps) => {
  const [note, setNote] = useState("");
  const { isSaving, problem, submit } = useSaving(async () => {
    const found = await onSubmit(note);
    // A closed dialog stays mounted until its animation ran, and the note is for one drawing.
    if (!found) {
      setNote("");
    }
    return found;
  });

  return (
    <form className="space-y-4" onSubmit={submit}>
      <Field
        hint="For example: the two cars must touch. Leave it empty to just try again."
        label="What should be different?"
      >
        {({ hintId, id }) => (
          <Textarea
            aria-describedby={hintId}
            className="max-h-40"
            dir="auto"
            id={id}
            maxLength={MAX_PICTURE_NOTE_LENGTH}
            onChange={(event) => {
              setNote(event.target.value);
            }}
            value={note}
          />
        )}
      </Field>
      <ProblemText problem={problem} />
      <Button disabled={isBusy || isSaving} type="submit">
        Make again
      </Button>
    </form>
  );
};

interface RemakeDialogProps extends RemakeFormProps {
  isDisabled: boolean;
  /** Which picture is made again. */
  title: string;
  tooltip?: string | undefined;
}

export const RemakeDialog = ({
  isBusy,
  isDisabled,
  onSubmit,
  title,
  tooltip,
}: RemakeDialogProps) => (
  <FormDialog
    buttonText="Make again"
    description="The new picture replaces this one and needs your approval."
    isDisabled={isDisabled}
    title={`Make the ${title} again`}
    tooltip={tooltip}
    variant="outline"
  >
    {(finish) => (
      <RemakeForm isBusy={isBusy} onSubmit={async (note) => finish(await onSubmit(note))} />
    )}
  </FormDialog>
);
