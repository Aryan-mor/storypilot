import { useState } from "react";
import { useSaving } from "@/lib/use-saving";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";
import { Field } from "./field";
import { ProblemText } from "./problem-text";

interface NameFormProps {
  firstName?: string;
  label: string;
  maxLength: number;
  /** Returns the problem, or an empty text when it worked. */
  onSubmit: (name: string) => Promise<string>;
  submitText: string;
}

/** The same form names something new and renames something old. */
export const NameForm = ({
  firstName = "",
  label,
  maxLength,
  onSubmit,
  submitText,
}: NameFormProps) => {
  const [name, setName] = useState(firstName);

  const { isSaving, problem, submit } = useSaving(async () => {
    const nextProblem = await onSubmit(name);
    if (!nextProblem) {
      setName(firstName);
    }
    return nextProblem;
  });

  return (
    <form className="space-y-4" onSubmit={submit}>
      <Field label={label}>
        {({ id }) => (
          <Input
            dir="auto"
            id={id}
            maxLength={maxLength}
            onChange={(event) => {
              setName(event.target.value);
            }}
            value={name}
          />
        )}
      </Field>
      <ProblemText problem={problem} />
      <Button disabled={isSaving || name.trim() === ""} type="submit">
        {submitText}
      </Button>
    </form>
  );
};
