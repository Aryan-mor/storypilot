import { describe, expect, it } from "vitest";
import { MAX_PEOPLE } from "@packages/core/scripts/script-limits";
import {
  addRow,
  areRowsComplete,
  canAddRow,
  changeRow,
  choicesOf,
  moveRow,
  removeRow,
  toPositions,
  toRows,
} from "./position-rows";

const rows = toRows([
  { characterId: "anna", side: "left", spot: "by the door" },
  { characterId: "ben", side: "right", spot: "at the table" },
]);

const names = (list: typeof rows): string[] => list.map(({ characterId }) => characterId);

describe("position rows", () => {
  it("move left and right, and stay at the ends", () => {
    expect(names(moveRow(rows, 1, -1))).toEqual(["ben", "anna"]);
    expect(names(moveRow(rows, 0, 1))).toEqual(["ben", "anna"]);
    expect(names(moveRow(rows, 0, -1))).toEqual(["anna", "ben"]);
    expect(names(moveRow(rows, 1, 1))).toEqual(["anna", "ben"]);
  });

  it("get a key of their own when added", () => {
    const added = addRow(removeRow(rows, 0));

    expect(added.map(({ key }) => key)).toEqual([1, 2]);
  });

  it("stop at the limit of people and of characters", () => {
    const full = Array.from({ length: MAX_PEOPLE }).reduce<typeof rows>(addRow, []);

    expect(canAddRow(full, MAX_PEOPLE + 1)).toBe(false);
    expect(canAddRow(rows, 2)).toBe(false);
    expect(canAddRow(rows, 3)).toBe(true);
  });

  it("offer each character once", () => {
    expect(choicesOf(["anna", "ben", "cara"], rows, 0)).toEqual(["anna", "cara"]);
  });

  it("are complete with a character and a spot, or when there are none", () => {
    expect(areRowsComplete([])).toBe(true);
    expect(areRowsComplete(rows)).toBe(true);
    expect(areRowsComplete(addRow(rows))).toBe(false);
    expect(areRowsComplete(changeRow(rows, 0, { spot: "  " }))).toBe(false);
  });

  it("are saved in their order with trimmed spots", () => {
    const [first] = toPositions(changeRow(rows, 0, { spot: " by the window " }));

    expect(first).toEqual({ characterId: "anna", side: "left", spot: "by the window" });
  });
});
