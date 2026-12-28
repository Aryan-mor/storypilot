import { useState } from "react";
import { OptionField } from "@/components/option-field";
import { TextForm } from "@/components/text-form";
import { KINDS, type Kind } from "@packages/db/worlds/worlds";
import { CHARACTER_FIELDS } from "./character-fields";

const TITLES: Record<Kind, string> = { man: "Man", woman: "Woman" };

interface CharacterText {
  description: string;
  name: string;
}

interface CharacterFormProps {
  firstKind?: Kind | null;
  firstText: CharacterText;
  needsKind?: boolean;
  /** Returns the problem, or an empty text when it worked. */
  onSubmit: (character: CharacterText & { kind?: Kind }) => Promise<string>;
  submitText: string;
}

export const CharacterForm = ({
  firstKind,
  firstText,
  needsKind = false,
  onSubmit,
  submitText,
}: CharacterFormProps) => {
  const [kind, setKind] = useState<Kind | "">(firstKind ?? "");

  return (
    <TextForm
      aside={
        <div className="w-32">
          <OptionField
            label="Kind"
            onChange={setKind}
            options={KINDS}
            placeholder="Choose"
            titleOf={(option) => TITLES[option]}
            value={kind}
          />
        </div>
      }
      fields={CHARACTER_FIELDS}
      firstText={firstText}
      isMissing={needsKind && kind === ""}
      onSubmit={(text) => onSubmit({ ...text, ...(kind ? { kind } : {}) })}
      submitText={submitText}
    />
  );
};
