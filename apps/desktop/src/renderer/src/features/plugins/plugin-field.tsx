import { Field } from "@/components/field";
import { OptionField } from "@/components/option-field";
import { MAX_SETTING_LENGTH, type PluginField } from "@packages/services/service-types";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";

interface PluginFieldInputProps {
  field: PluginField;
  /** Whether a secret is saved. */
  isSaved: boolean;
  onChange: (value: string) => void;
  onRemoveSecret: () => void;
  value: string;
}

export const PluginFieldInput = ({
  field,
  isSaved,
  onChange,
  onRemoveSecret,
  value,
}: PluginFieldInputProps) => {
  if (field.type === "choice") {
    return (
      <OptionField
        hint={field.hint}
        label={field.label}
        onChange={onChange}
        options={field.options}
        titleOf={(option) => option}
        value={value}
      />
    );
  }
  const isSecret = field.type === "secret";
  return (
    <Field hint={field.hint} label={field.label}>
      {({ hintId, id }) => (
        <div className="flex gap-2">
          <Input
            aria-describedby={field.hint ? hintId : undefined}
            autoComplete="off"
            dir="auto"
            id={id}
            maxLength={MAX_SETTING_LENGTH}
            onChange={(event) => {
              onChange(event.target.value);
            }}
            placeholder={isSecret && isSaved ? "Saved. Leave empty to keep it." : undefined}
            spellCheck={false}
            type={isSecret ? "password" : "text"}
            value={value}
          />
          {isSecret && isSaved ? (
            <Button
              aria-label={`Remove the saved ${field.label}`}
              onClick={onRemoveSecret}
              type="button"
              variant="ghost"
            >
              Remove
            </Button>
          ) : null}
        </div>
      )}
    </Field>
  );
};
