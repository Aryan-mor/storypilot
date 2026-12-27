import { useState } from "react";
import { OptionField } from "@/components/option-field";
import { TextForm } from "@/components/text-form";
import { GENDERS, type Gender } from "@packages/db/characters/genders";
import { CHARACTER_FIELDS } from "./character-fields";

const TITLES: Record<Gender, string> = { man: "Man", woman: "Woman" };

interface CharacterText {
  description: string;
  name: string;
}

interface CharacterFormProps {
  firstGender?: Gender | null;
  firstText: CharacterText;
  needsGender?: boolean;
  /** Returns the problem, or an empty text when it worked. */
  onSubmit: (character: CharacterText & { gender?: Gender }) => Promise<string>;
  submitText: string;
}

export const CharacterForm = ({
  firstGender,
  firstText,
  needsGender = false,
  onSubmit,
  submitText,
}: CharacterFormProps) => {
  const [gender, setGender] = useState<Gender | "">(firstGender ?? "");

  return (
    <TextForm
      aside={
        <div className="w-32">
          <OptionField
            label="Gender"
            onChange={setGender}
            options={GENDERS}
            placeholder="Choose"
            titleOf={(option) => TITLES[option]}
            value={gender}
          />
        </div>
      }
      fields={CHARACTER_FIELDS}
      firstText={firstText}
      isMissing={needsGender && gender === ""}
      onSubmit={(text) => onSubmit({ ...text, ...(gender ? { gender } : {}) })}
      submitText={submitText}
    />
  );
};
