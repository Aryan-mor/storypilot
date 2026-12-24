import { useState, type SyntheticEvent } from "react";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";
import { Field } from "./field";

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
  const [problem, setProblem] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const save = async (): Promise<void> => {
    setIsSaving(true);
    const nextProblem = await onSubmit(name);
    setIsSaving(false);
    setProblem(nextProblem);
    if (!nextProblem) {
      setName(firstName);
    }
  };

  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    void save();
  };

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
      {problem ? (
        <p className="text-sm text-destructive" role="alert">
          {problem}
        </p>
      ) : null}
      <Button disabled={isSaving || name.trim() === ""} type="submit">
        {submitText}
      </Button>
    </form>
  );
};
