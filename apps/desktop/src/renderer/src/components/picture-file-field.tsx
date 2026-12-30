import { Field } from "@/components/field";
import { PICTURE_MEDIA_TYPES } from "@packages/pictures/picture-options";
import { Input } from "@packages/ui/components/input";

interface PictureFileFieldProps {
  hint?: string;
  label: string;
  onChange: (file: File | undefined) => void;
}

export const PictureFileField = ({ hint, label, onChange }: PictureFileFieldProps) => (
  <Field hint={hint} label={label}>
    {({ hintId, id }) => (
      <Input
        accept={PICTURE_MEDIA_TYPES.join(",")}
        aria-describedby={hint ? hintId : undefined}
        id={id}
        onChange={(event) => {
          onChange(event.target.files?.[0]);
        }}
        type="file"
      />
    )}
  </Field>
);
