import { useState } from "react";
import { Field } from "@/components/field";
import { ProblemText } from "@/components/problem-text";
import { useSaving } from "@/lib/use-saving";
import {
  TABGATE_CHAT_MODEL,
  TABGATE_PICTURE_MODEL,
  TABGATE_URL,
} from "@packages/services/tabgate/address";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";
import type { TabgateInput } from "../../../../shared/tabgate";

const EMPTY: TabgateInput = { address: TABGATE_URL, chatModel: "", key: "", pictureModel: "" };

const FIELDS = [
  { isSecret: false, label: "Address", name: "address", placeholder: TABGATE_URL },
  { isSecret: true, label: "Key", name: "key", placeholder: "" },
  {
    isSecret: false,
    label: "Chat model (optional)",
    name: "chatModel",
    placeholder: TABGATE_CHAT_MODEL,
  },
  {
    isSecret: false,
    label: "Picture model (optional)",
    name: "pictureModel",
    placeholder: TABGATE_PICTURE_MODEL,
  },
] as const;

interface ManualFormProps {
  /** Returns the problem, or an empty text when it worked. */
  onSubmit: (input: TabgateInput) => Promise<string>;
}

export const ManualForm = ({ onSubmit }: ManualFormProps) => {
  const [input, setInput] = useState(EMPTY);
  const { isSaving, problem, submit } = useSaving(() => onSubmit(input));

  return (
    <form className="space-y-4" onSubmit={submit}>
      {FIELDS.map(({ isSecret, label, name, placeholder }) => (
        <Field key={name} label={label}>
          {({ id }) => (
            <Input
              autoComplete="off"
              id={id}
              onChange={(event) => {
                setInput((current) => ({ ...current, [name]: event.target.value }));
              }}
              placeholder={placeholder}
              spellCheck={false}
              type={isSecret ? "password" : "text"}
              value={input[name]}
            />
          )}
        </Field>
      ))}
      <ProblemText problem={problem} />
      <Button disabled={isSaving} type="submit">
        Save
      </Button>
    </form>
  );
};
