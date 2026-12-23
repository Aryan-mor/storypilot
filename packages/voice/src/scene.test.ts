import { describe, expect, it } from "vitest";
import { groupBySpeakers } from "./scene";

const lines = (...speakers: string[]) => speakers.map((speaker) => ({ speaker, text: "Hi" }));
const speakersOf = (groups: { speaker: string }[][]) =>
  groups.map((group) => group.map(({ speaker }) => speaker).join(""));

describe("groupBySpeakers", () => {
  it("keeps two speakers together", () => {
    expect(speakersOf(groupBySpeakers(lines("A", "B", "A"), 2))).toEqual(["ABA"]);
  });

  it("starts a new group at the third speaker and keeps the order", () => {
    expect(speakersOf(groupBySpeakers(lines("A", "B", "C", "A"), 2))).toEqual(["AB", "CA"]);
  });

  it("makes no groups from no lines", () => {
    expect(groupBySpeakers([], 2)).toEqual([]);
  });
});
