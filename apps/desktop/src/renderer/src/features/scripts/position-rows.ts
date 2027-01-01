import { MAX_PEOPLE } from "@packages/core/scripts/script-limits";
import type { Side } from "@packages/db/scripts/style-enums";

interface Position {
  characterId: string;
  side: Side;
  spot: string;
}

/** A position while it is edited. The key stays with the row when it moves. */
export interface PositionRow extends Position {
  key: number;
}

export const toRows = (positions: readonly Position[]): PositionRow[] =>
  positions.map(({ characterId, side, spot }, key) => ({ characterId, key, side, spot }));

export const toPositions = (rows: readonly PositionRow[]): Position[] =>
  rows.map(({ characterId, side, spot }) => ({ characterId, side, spot: spot.trim() }));

export const nextKey = (rows: readonly PositionRow[]): number =>
  Math.max(-1, ...rows.map(({ key }) => key)) + 1;

export const addRow = (rows: readonly PositionRow[]): PositionRow[] => [
  ...rows,
  { characterId: "", key: nextKey(rows), side: "center", spot: "" },
];

export const canAddRow = (rows: readonly PositionRow[], characterCount: number): boolean =>
  rows.length < Math.min(MAX_PEOPLE, characterCount);

export const changeRow = (
  rows: readonly PositionRow[],
  key: number,
  change: Partial<Position>,
): PositionRow[] => rows.map((row) => (row.key === key ? { ...row, ...change } : row));

export const removeRow = (rows: readonly PositionRow[], key: number): PositionRow[] =>
  rows.filter((row) => row.key !== key);

/** Moves a row one step towards the viewer's left (-1) or right (1). */
export const moveRow = (rows: readonly PositionRow[], key: number, step: -1 | 1): PositionRow[] => {
  const from = rows.findIndex((row) => row.key === key);
  const moved = rows[from];
  const other = rows[from + step];
  if (!moved || !other) {
    return [...rows];
  }
  return rows.with(from, other).with(from + step, moved);
};

/** The characters that this row can have: everybody who is not in another row. */
export const choicesOf = (
  characterIds: readonly string[],
  rows: readonly PositionRow[],
  key: number,
): string[] => {
  const taken = new Set(rows.filter((row) => row.key !== key).map((row) => row.characterId));
  return characterIds.filter((id) => !taken.has(id));
};

export const areRowsComplete = (rows: readonly PositionRow[]): boolean =>
  rows.every(({ characterId, spot }) => characterId !== "" && spot.trim() !== "");
