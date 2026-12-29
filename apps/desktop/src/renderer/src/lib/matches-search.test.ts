import { describe, expect, it } from "vitest";
import { matchesSearch } from "./matches-search";

describe("matchesSearch", () => {
  it("finds a part of a name, whatever the case", () => {
    expect(matchesSearch("Mary Jane", " JAN ")).toBe(true);
    expect(matchesSearch("Alex", "aram")).toBe(false);
  });

  it("finds everything without a search", () => {
    expect(matchesSearch("Alex", "  ")).toBe(true);
  });

  it("finds names in other writings", () => {
    expect(matchesSearch("آرام", "رام")).toBe(true);
  });
});
