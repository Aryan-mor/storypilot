import { Search, X } from "lucide-react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@packages/ui/components/input-group";

interface SearchFieldProps {
  label: string;
  onChange: (search: string) => void;
  value: string;
}

export const SearchField = ({ label, onChange, value }: SearchFieldProps) => (
  <InputGroup className="w-64 bg-card">
    <InputGroupAddon>
      <Search />
    </InputGroupAddon>
    <InputGroupInput
      aria-label={label}
      dir="auto"
      onChange={(event) => {
        onChange(event.target.value);
      }}
      placeholder={label}
      value={value}
    />
    {value ? (
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          aria-label="Clear the search"
          onClick={() => {
            onChange("");
          }}
          size="icon-xs"
        >
          <X />
        </InputGroupButton>
      </InputGroupAddon>
    ) : null}
  </InputGroup>
);
