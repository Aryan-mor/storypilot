import { describe, expect, it } from "vitest";
import {
  CARD_MINIMUM_SECONDS,
  cardReserveSeconds,
  lengthProblem,
  pauseReserveSeconds,
  spokenMaxSeconds,
  VOTE_CARD_RESERVE_SECONDS,
  wantedShots,
} from "./episode-length";

describe("episode length", () => {
  it.each([
    [0, 180, "Use whole seconds of at least 1"],
    [60.5, 180, "Use whole seconds of at least 1"],
    [60, 60, "The minimum must be less than the maximum"],
    [90, 60, "The minimum must be less than the maximum"],
    [60, 65, "Leave enough time for the pauses and the end card"],
    [60, 180, ""],
  ])("rejects %s to %s with %s", (minSeconds, maxSeconds, problem) => {
    expect(lengthProblem(minSeconds, maxSeconds)).toBe(problem);
  });

  it("keeps the minimum at or under the spoken maximum for every valid pair", () => {
    expect(lengthProblem(45, 90)).toBe("");
    expect(45).toBeLessThanOrEqual(spokenMaxSeconds(90, "question"));
    expect(60).toBeLessThanOrEqual(spokenMaxSeconds(180, "question"));
  });

  it("reserves the timeline minimum for a title card and more for a vote", () => {
    expect(cardReserveSeconds("to_be_continued")).toBe(CARD_MINIMUM_SECONDS);
    expect(cardReserveSeconds("end_of_story")).toBe(CARD_MINIMUM_SECONDS);
    expect(cardReserveSeconds("question")).toBe(VOTE_CARD_RESERVE_SECONDS);
    expect(pauseReserveSeconds(180, "question")).toBe(17);
    expect(pauseReserveSeconds(180, "end_of_story")).toBe(18);
    expect(spokenMaxSeconds(180, "question")).toBe(148);
    expect(spokenMaxSeconds(180, "end_of_story")).toBe(157);
  });

  it("asks for more shots when the episode may be longer", () => {
    expect(wantedShots(60, 115).max).toBeLessThan(
      wantedShots(60, spokenMaxSeconds(180, "end_of_story")).max,
    );
    expect(wantedShots(60, spokenMaxSeconds(180, "question")).max).toBeGreaterThan(28);
  });
});
