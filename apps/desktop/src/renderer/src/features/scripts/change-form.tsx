import { useState } from "react";
import { Field } from "@/components/field";
import { ProblemText } from "@/components/problem-text";
import { useSaving } from "@/lib/use-saving";
import { MAX_NOTES_LENGTH } from "@packages/core/scripts/script-limits";
import { Button } from "@packages/ui/components/button";
import { Textarea } from "@packages/ui/components/textarea";

interface ChangeFormProps {
  isBusy: boolean;
  /** Returns the problem, or an empty text when the change was asked for. */
  onSubmit: (notes: string) => Promise<string>;
}

export const ChangeForm = ({ isBusy, onSubmit }: ChangeFormProps) => {
  const [notes, setNotes] = useState("");
  const { isSaving, problem, submit } = useSaving(() => onSubmit(notes));

  return (
    <form className="space-y-4" onSubmit={submit}>
      <Field label="What should change?">
        {({ id }) => (
          <Textarea
            className="max-h-60"
            dir="auto"
            id={id}
            maxLength={MAX_NOTES_LENGTH}
            onChange={(event) => {
              setNotes(event.target.value);
            }}
            value={notes}
          />
        )}
      </Field>
      <ProblemText problem={problem} />
      <Button disabled={isBusy || isSaving || notes.trim() === ""} type="submit">
        Send
      </Button>
    </form>
  );
};
