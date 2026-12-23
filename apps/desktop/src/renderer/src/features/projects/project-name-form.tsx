import { useState, type SyntheticEvent } from "react";
import { Field } from "@/components/field";
import { MAX_PROJECT_NAME_LENGTH } from "@packages/core/projects/project-limits";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";

interface ProjectNameFormProps {
  firstName?: string;
  label: string;
  /** Returns the problem, or an empty text when it worked. */
  onSubmit: (name: string) => Promise<string>;
  submitText: string;
}

/** The same form names a new project and renames an old one. */
export const ProjectNameForm = ({
  firstName = "",
  label,
  onSubmit,
  submitText,
}: ProjectNameFormProps) => {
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
            maxLength={MAX_PROJECT_NAME_LENGTH}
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
