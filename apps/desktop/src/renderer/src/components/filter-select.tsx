import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@packages/ui/components/select";

interface FilterSelectProps {
  /** Said to screen readers, because the chosen value stands alone. */
  label: string;
  onChange: (value: string) => void;
  options: readonly { title: string; value: string }[];
  value: string;
}

/** A small choice of what a list shows. */
export const FilterSelect = ({ label, onChange, options, value }: FilterSelectProps) => (
  <Select onValueChange={onChange} value={value}>
    <SelectTrigger aria-label={label} className="min-w-40 bg-card">
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      {options.map((option) => (
        <SelectItem key={option.value} value={option.value}>
          {option.title}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);
