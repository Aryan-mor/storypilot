import { useState } from "react";
import { OptionField } from "@/components/option-field";
import { TextForm } from "@/components/text-form";
import { SUBJECTS, type Subject } from "@packages/db/worlds/worlds";
import { kindFields, SUBJECT_TITLES, type KindText } from "./world-fields";

interface KindFormProps {
  firstSubject?: Subject;
  firstText: KindText;
  /** Returns the problem, or an empty text when it worked. */
  onSubmit: (kind: KindText & { subject: Subject }) => Promise<string>;
  submitText: string;
}

export const KindForm = ({
  firstSubject = "adult",
  firstText,
  onSubmit,
  submitText,
}: KindFormProps) => {
  const [subject, setSubject] = useState(firstSubject);

  return (
    <TextForm
      aside={() => (
        <div className="w-36">
          <OptionField
            label="This is"
            onChange={setSubject}
            options={SUBJECTS}
            titleOf={(option) => SUBJECT_TITLES[option]}
            value={subject}
          />
        </div>
      )}
      fields={kindFields(subject)}
      firstText={firstText}
      onSubmit={(text) => onSubmit({ ...text, subject })}
      submitText={submitText}
    />
  );
};
