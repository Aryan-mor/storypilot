import { ToggleGroup, ToggleGroupItem } from "@packages/ui/components/toggle-group";
import { ALL_KINDS } from "./character-filters";

// An empty value means nothing is pressed, and a kind may be named "all".
const EVERY = "all";
const PREFIX = "kind:";

interface KindFilterProps {
  names: readonly string[];
  onChange: (kind: string) => void;
  value: string;
}

export const KindFilter = ({ names, onChange, value }: KindFilterProps) => (
  <ToggleGroup
    aria-label="Kind"
    className="bg-card"
    onValueChange={(next) => {
      // Pressing the chosen one again keeps it.
      if (next) {
        onChange(next.startsWith(PREFIX) ? next.slice(PREFIX.length) : ALL_KINDS);
      }
    }}
    type="single"
    value={value === ALL_KINDS ? EVERY : `${PREFIX}${value}`}
    variant="outline"
  >
    <ToggleGroupItem className="px-3" value={EVERY}>
      All
    </ToggleGroupItem>
    {names.map((name) => (
      <ToggleGroupItem className="px-3" key={name} value={`${PREFIX}${name}`}>
        {name}
      </ToggleGroupItem>
    ))}
  </ToggleGroup>
);
