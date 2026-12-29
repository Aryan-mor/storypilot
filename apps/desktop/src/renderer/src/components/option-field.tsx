import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@packages/ui/components/select";
import { Field } from "./field";

interface OptionFieldProps<Option extends string> {
  hint?: string | undefined;
  label: string;
  onChange: (option: Option) => void;
  options: readonly Option[];
  /** Shown while nothing is chosen. */
  placeholder?: string;
  titleOf: (option: Option) => string;
  value: Option | "";
}

/** A labelled list from which the user picks one. */
export const OptionField = <Option extends string>({
  hint,
  label,
  onChange,
  options,
  placeholder,
  titleOf,
  value,
}: OptionFieldProps<Option>) => {
  const change = (option: Option): void => {
    onChange(option);
  };
  return (
    <Field hint={hint} label={label}>
      {({ hintId, id }) => (
        <Select onValueChange={change} value={value}>
          <SelectTrigger aria-describedby={hint ? hintId : undefined} className="w-full" id={id}>
            <SelectValue placeholder={placeholder} />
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
