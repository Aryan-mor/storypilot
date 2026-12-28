import { useState } from "react";
import { OptionField } from "@/components/option-field";
import { TextForm } from "@/components/text-form";
import { MEDIUMS, type Medium } from "@packages/db/worlds/worlds";
import { MEDIUM_TITLES, worldFields, type WorldText } from "./world-fields";

interface WorldFormProps {
  firstMedium?: Medium;
  firstText: WorldText;
  /** Returns the problem, or an empty text when it worked. */
  onSubmit: (world: WorldText & { medium: Medium }) => Promise<string>;
  submitText: string;
}

export const WorldForm = ({
  firstMedium = "drawing",
  firstText,
  onSubmit,
  submitText,
}: WorldFormProps) => {
  const [medium, setMedium] = useState(firstMedium);

  return (
    <TextForm
      aside={() => (
        <div className="w-36">
          <OptionField
            label="Pictures"
            onChange={setMedium}
            options={MEDIUMS}
            titleOf={(option) => MEDIUM_TITLES[option]}
            value={medium}
          />
        </div>
      )}
      fields={worldFields(medium)}
      firstText={firstText}
      onSubmit={(text) => onSubmit({ ...text, medium })}
      submitText={submitText}
    />
  );
};
