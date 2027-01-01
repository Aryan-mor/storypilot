import { useEffect, useRef, useState } from "react";
import { ProblemText } from "@/components/problem-text";
import { useSaving } from "@/lib/use-saving";
import { Button } from "@packages/ui/components/button";
import { PositionRowFields } from "./position-row-fields";
import {
  addRow,
  areRowsComplete,
  canAddRow,
  changeRow,
  choicesOf,
  moveRow,
  nextKey,
  removeRow,
  toPositions,
  toRows,
  type PositionRow,
} from "./position-rows";

interface PositionsFormProps {
  /** Those of the episode. */
  characters: readonly { id: string; name: string }[];
  isBusy: boolean;
  /** Returns the problem, or an empty text when they were saved. */
  onSubmit: (positions: ReturnType<typeof toPositions>) => Promise<string>;
  positions: Parameters<typeof toRows>[0];
}

/** One row for each person, from the viewer's left to right. */
export const PositionsForm = ({ characters, isBusy, onSubmit, positions }: PositionsFormProps) => {
  const [rows, setRows] = useState(() => toRows(positions));
  /** What gets the focus after a change of rows took its button away. */
  const [focus, setFocus] = useState<{ selector: string }>();
  const form = useRef<HTMLFormElement>(null);
  const { isSaving, problem, submit } = useSaving(() => onSubmit(toPositions(rows)));
  const characterIds = characters.map(({ id }) => id);

  useEffect(() => {
    if (focus) {
      form.current?.querySelector<HTMLElement>(focus.selector)?.focus();
    }
  }, [focus]);

  const add = (): void => {
    setFocus({ selector: `[data-focus="who-${String(nextKey(rows))}"] button` });
    setRows(addRow(rows));
  };

  const move = ({ key }: PositionRow, step: -1 | 1): void => {
    const moved = moveRow(rows, key, step);
    const at = moved.findIndex((row) => row.key === key);
    const isAtEnd = step === -1 ? at === 0 : at === moved.length - 1;
    const direction = (step === -1) === isAtEnd ? "down" : "up";
    setFocus({ selector: `[data-focus="${direction}-${String(key)}"]` });
    setRows(moved);
  };

  const remove = ({ key }: PositionRow): void => {
    setFocus({ selector: '[data-focus="add"]' });
    setRows(removeRow(rows, key));
  };

  return (
    <form className="space-y-4" onSubmit={submit} ref={form}>
      {rows.map((row, index) => (
        <PositionRowFields
          characters={characters}
          choices={choicesOf(characterIds, rows, row.key)}
          isFirst={index === 0}
          isLast={index === rows.length - 1}
          key={row.key}
          number={index + 1}
          onChange={(change) => {
            setRows(changeRow(rows, row.key, change));
          }}
          onMove={(step) => {
            move(row, step);
          }}
          onRemove={() => {
            remove(row);
          }}
          row={row}
        />
      ))}
      <div>
        <Button
          data-focus="add"
          disabled={!canAddRow(rows, characters.length)}
          onClick={add}
          size="sm"
          type="button"
          variant="outline"
        >
          Add person
        </Button>
      </div>
      <ProblemText problem={problem} />
      <Button
        className="flex"
        disabled={isBusy || isSaving || !areRowsComplete(rows)}
        type="submit"
      >
        Save positions
      </Button>
    </form>
  );
};
