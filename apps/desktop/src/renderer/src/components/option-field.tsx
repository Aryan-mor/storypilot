import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@packages/ui/components/select";
import { Field } from "./field";

interface OptionFieldProps<Option extends string> {
  label: string;
  onChange: (option: Option) => void;
  options: readonly Option[];
  titleOf: (option: Option) => string;
  value: Option;
}

/** A labelled list from which the user picks one. */
export const OptionField = <Option extends string>({
  label,
  onChange,
  options,
  titleOf,
  value,
}: OptionFieldProps<Option>) => {
  const change = (option: Option): void => {
    onChange(option);
  };
  return (
    <Field label={label}>
      {({ id }) => (
        <Select onValueChange={change} value={value}>
          <SelectTrigger className="w-full" id={id}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option} value={option}>
                {titleOf(option)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </Field>
  );
};
