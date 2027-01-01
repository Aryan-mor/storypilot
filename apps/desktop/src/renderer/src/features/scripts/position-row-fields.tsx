import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { Field } from "@/components/field";
import { OptionField } from "@/components/option-field";
import { TEXT_LENGTHS } from "@packages/core/scripts/script-limits";
import { SIDES, type Side } from "@packages/db/scripts/style-enums";
import { Button } from "@packages/ui/components/button";
import { Input } from "@packages/ui/components/input";
import type { PositionRow } from "./position-rows";

export const SIDE_TITLES = {
  center: "Center",
  left: "Left",
  right: "Right",
} as const satisfies Record<Side, string>;

interface PositionRowFieldsProps {
  characters: readonly { id: string; name: string }[];
  /** Those that no other row has. */
  choices: readonly string[];
  isFirst: boolean;
  isLast: boolean;
  /** One-based, from the viewer's left. */
  number: number;
  onChange: (change: Partial<Omit<PositionRow, "key">>) => void;
  onMove: (step: -1 | 1) => void;
  onRemove: () => void;
  row: PositionRow;
}

export const PositionRowFields = ({
  characters,
  choices,
  isFirst,
  isLast,
  number,
  onChange,
  onMove,
  onRemove,
  row,
}: PositionRowFieldsProps) => {
  const person = `person ${String(number)}`;
  const nameOf = (id: string): string =>
    characters.find((character) => character.id === id)?.name ?? "";

  return (
    <fieldset className="min-w-0 space-y-3 rounded-lg border p-3">
      <legend className="px-1 text-sm font-medium">Person {number}</legend>
      <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-3">
        <div data-focus={`who-${String(row.key)}`}>
          <OptionField
            label="Who"
            onChange={(characterId) => {
              onChange({ characterId });
            }}
            options={choices}
            placeholder="Choose a character"
            titleOf={nameOf}
            value={row.characterId}
          />
        </div>
        <OptionField
          label="Side"
          onChange={(side) => {
            onChange({ side });
          }}
          options={SIDES}
          titleOf={(side) => SIDE_TITLES[side]}
          value={row.side}
        />
      </div>
      <Field label="Spot">
        {({ id }) => (
          <Input
            dir="auto"
            id={id}
            maxLength={TEXT_LENGTHS.spot}
            onChange={(event) => {
              onChange({ spot: event.target.value });
            }}
            placeholder="Seated in the gold chair at the left end of the table, facing right"
            value={row.spot}
          />
        )}
      </Field>
      <div className="flex justify-end gap-1">
        <Button
          aria-label={`Move ${person} up`}
          data-focus={`up-${String(row.key)}`}
          disabled={isFirst}
          onClick={() => {
            onMove(-1);
          }}
          size="icon"
          title="Move up (further left)"
          type="button"
          variant="ghost"
        >
          <ArrowUp aria-hidden />
        </Button>
        <Button
          aria-label={`Move ${person} down`}
          data-focus={`down-${String(row.key)}`}
          disabled={isLast}
          onClick={() => {
            onMove(1);
          }}
          size="icon"
          title="Move down (further right)"
          type="button"
          variant="ghost"
        >
          <ArrowDown aria-hidden />
        </Button>
        <Button
          aria-label={`Remove ${person}`}
          onClick={onRemove}
          size="icon"
          title="Remove"
          type="button"
          variant="ghost"
        >
          <Trash2 aria-hidden />
        </Button>
      </div>
    </fieldset>
  );
};
