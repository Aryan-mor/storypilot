import { useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { useSaving } from "@/lib/use-saving";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";
import { Textarea } from "@packages/ui/components/textarea";
import { Field } from "./field";
import { ProblemText } from "./problem-text";

export interface TextField<Name extends string> {
  hint?: string;
  isLong?: boolean;
  isOptional?: boolean;
  label: string;
  maxLength: number;
  name: Name;
}

interface TextFormProps<Name extends string> {
  /** Another input, right of the first field, which may fill in texts. */
  aside?: (setText: Dispatch<SetStateAction<Record<Name, string>>>) => ReactNode;
  /** Inputs that are not texts, above the button. */
  extra?: ReactNode;
  fields: readonly TextField<Name>[];
  firstText: Record<Name, string>;
  /** Something besides the texts is still missing. */
  isMissing?: boolean;
  /** Returns the problem, or an empty text when it worked. */
  onSubmit: (text: Record<Name, string>) => Promise<string>;
  submitText: string;
}

/** A form of texts. Those that are not optional have to be filled in. */
export const TextForm = <Name extends string>({
  aside,
  extra,
  fields,
  firstText,
  isMissing = false,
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
      {fields.map(({ hint, isLong = false, isOptional = false, label, maxLength, name }, index) => {
        const field = (
          <Field
            key={name}
            label={isOptional ? `${label} (optional)` : label}
            {...(hint === undefined ? {} : { hint })}
          >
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
              return isLong ? (
                <>
                  <Textarea className="max-h-60" {...props} />
                  <p className="text-end text-xs text-muted-foreground tabular-nums">
                    {text[name].length} / {maxLength}
                  </p>
                </>
              ) : (
                <Input {...props} />
              );
            }}
          </Field>
        );
        return index === 0 && aside ? (
          <div className="flex items-start gap-3" key={name}>
            <div className="min-w-0 flex-1">{field}</div>
            {aside(setText)}
          </div>
        ) : (
          field
        );
      })}
      {extra}
      <ProblemText problem={problem} />
      <Button
        disabled={
          isSaving ||
          isMissing ||
          fields.some(({ isOptional = false, name }) => !isOptional && text[name].trim() === "")
        }
        type="submit"
      >
        {submitText}
      </Button>
    </form>
  );
};
