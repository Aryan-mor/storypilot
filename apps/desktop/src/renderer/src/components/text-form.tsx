import { useState } from "react";
import { useSaving } from "@/lib/use-saving";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";
import { Textarea } from "@packages/ui/components/textarea";
import { Field } from "./field";
import { ProblemText } from "./problem-text";

export interface TextField<Name extends string> {
  hint?: string;
  isLong?: boolean;
  label: string;
  maxLength: number;
  name: Name;
}

interface TextFormProps<Name extends string> {
  fields: readonly TextField<Name>[];
  firstText: Record<Name, string>;
  /** Returns the problem, or an empty text when it worked. */
  onSubmit: (text: Record<Name, string>) => Promise<string>;
  submitText: string;
}

/** A form of texts that all have to be filled in. */
export const TextForm = <Name extends string>({
  fields,
  firstText,
  onSubmit,
  submitText,
}: TextFormProps<Name>) => {
  const [text, setText] = useState(firstText);
  const { isSaving, problem, submit } = useSaving(async () => {
    const nextProblem = await onSubmit(text);
    if (!nextProblem) {
      setText(firstText);
    }
    return nextProblem;
  });

  return (
    <form className="space-y-4" onSubmit={submit}>
      {fields.map(({ hint, isLong = false, label, maxLength, name }) => (
        <Field key={name} label={label} {...(hint === undefined ? {} : { hint })}>
          {({ hintId, id }) => {
            const props = {
              "aria-describedby": hint ? hintId : undefined,
              dir: "auto",
              id,
              maxLength,
              onChange: ({ target }: { target: { value: string } }) => {
                setText((old) => ({ ...old, [name]: target.value }));
              },
              value: text[name],
            };
            return isLong ? <Textarea className="max-h-60" {...props} /> : <Input {...props} />;
          }}
        </Field>
      ))}
      <ProblemText problem={problem} />
      <Button
        disabled={isSaving || fields.some(({ name }) => text[name].trim() === "")}
        type="submit"
      >
        {submitText}
      </Button>
    </form>
  );
};
