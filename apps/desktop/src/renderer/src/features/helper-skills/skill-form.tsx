import { useState } from "react";
import { OptionField } from "@/components/option-field";
import { TextForm } from "@/components/text-form";
import {
  HELPER_SKILL_CATEGORIES,
  type HelperSkillCategory,
} from "@packages/db/helper-skills/categories";
import { SKILL_FIELDS, type SkillText } from "./skill-fields";
import { CATEGORY_TITLES } from "./skill-titles";

interface SkillFormProps {
  firstCategory?: HelperSkillCategory;
  firstText: SkillText;
  /** Returns the problem, or an empty text when it worked. */
  onSubmit: (skill: SkillText & { category: HelperSkillCategory }) => Promise<string>;
  submitText: string;
}

/** The name, category, description and markdown text of a skill of the user. */
export const SkillForm = ({
  firstCategory = "script",
  firstText,
  onSubmit,
  submitText,
}: SkillFormProps) => {
  const [category, setCategory] = useState(firstCategory);

  return (
    <TextForm
      extra={
        <div className="w-64">
          <OptionField
            label="Category"
            onChange={setCategory}
            options={HELPER_SKILL_CATEGORIES}
            titleOf={(option) => CATEGORY_TITLES[option]}
            value={category}
          />
        </div>
      }
      fields={SKILL_FIELDS}
      firstText={firstText}
      onSubmit={(text) => onSubmit({ ...text, category })}
      submitText={submitText}
    />
  );
};
