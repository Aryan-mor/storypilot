import { describe, expect, it } from "vitest";
import { findComputerProblem, listWarnings, type Computer } from "./computer";
import { parseCard } from "./graphics-card";
import { FREE_COMPUTER } from "./stand-in";
import { framesFor, takeSeconds } from "./take-format";
import { findBusyReason, waitUntilFree } from "./wait-until-free";

const TIMES = { lookAgainMs: 1, waitMs: 1 };

const withCard = (change: Partial<NonNullable<Computer["card"]>>, rest: Partial<Computer> = {}) => {
  const { card } = FREE_COMPUTER;
  return { ...FREE_COMPUTER, ...rest, card: card && { ...card, ...change } };
};

describe("the graphics card", () => {
  it("is read from what the driver reports", () => {
    const card = parseCard(
      "610.91, 5846, 35, 555, 3105, 8188, 48, NVIDIA GeForce RTX 4070 Laptop GPU\n",
    );
    expect(card).toMatchObject({
      driver: "610.91",
      freeMemoryMb: 5846,
      memoryMb: 8188,
      name: "NVIDIA GeForce RTX 4070 Laptop GPU",
      temperature: 48,
    });
  });

  it("does not look busy because it rests at a low speed", () => {
    const resting = parseCard("610.91, 5846, 35, 555, 3105, 8188, 48, Card");
    const working = parseCard("610.91, 3000, 95, 2700, 3105, 8188, 78, Card");
    expect(resting?.load).toBeCloseTo(0.06, 2);
    expect(working?.load).toBeCloseTo(0.83, 2);
  });

  it("is missing when nothing is reported", () => {
    expect(parseCard("")).toBeUndefined();
    expect(parseCard("No devices were found")).toBeUndefined();
  });
});

describe("the check of the computer", () => {
  it("accepts what was tested", () => {
    expect(findComputerProblem(FREE_COMPUTER)).toBeUndefined();
    expect(listWarnings(FREE_COMPUTER)).toEqual([]);
  });

  it.each([
    [withCard({ memoryMb: 4096 }), "4 GB of memory"],
    [withCard({ driver: "572.16" }), "driver 572.16 is too old"],
    [withCard({}, { memoryGb: 15.8 }), "16 GB of memory (RAM)"],
    [withCard({}, { freeDiskGb: 4 }), "only 4 GB free"],
  ])("says what is not enough", (computer, problem) => {
    expect(findComputerProblem(computer)).toContain(problem);
  });

  it("warns about what was not tested", () => {
    expect(listWarnings(withCard({ memoryMb: 6144 }, { memoryGb: 31.8 }))).toEqual([
      expect.stringContaining("6 GB"),
      expect.stringContaining("32 GB"),
    ]);
  });
});

describe("waiting for a free computer", () => {
  it.each([
    [withCard({ load: 0.6 }), "Another program is using the graphics card"],
    [withCard({ freeMemoryMb: 2000 }), "2.0 GB free, 4 GB needed"],
    [withCard({}, { freeMemoryGb: 12 }), "12.0 GB, 24.0 GB needed"],
    [withCard({ temperature: 84 }), "cools down (84 °C)"],
  ])("tells why", (computer, reason) => {
    expect(findBusyReason(computer, false)).toContain(reason);
  });

  it("asks a computer with less memory for less", () => {
    expect(findBusyReason(withCard({}, { freeMemoryGb: 20, memoryGb: 32 }), false)).toBeUndefined();
  });

  it("goes on only when the card has cooled down, not at the first degree less", async () => {
    const degrees = [84, 80, 75, 69, 69];
    const reasons: string[] = [];
    const read = () => Promise.resolve(withCard({ temperature: degrees.shift() ?? 60 }));
    await waitUntilFree(
      read,
      (reason) => reasons.push(reason),
      new AbortController().signal,
      TIMES,
    );
    expect(reasons).toEqual(
      [84, 80, 75].map((heat) => `The graphics card cools down (${heat} °C)`),
    );
    expect(degrees).toEqual([]);
  });

  it("looks twice, because one look can fall between two jobs", async () => {
    const loads = [0.05, 0.9, 0.05, 0.05];
    const reasons: string[] = [];
    const read = () => Promise.resolve(withCard({ load: loads.shift() ?? 0 }));
    await waitUntilFree(
      read,
      (reason) => reasons.push(reason),
      new AbortController().signal,
      TIMES,
    );
    expect(reasons).toHaveLength(1);
    expect(loads).toEqual([]);
  });

  it("ends when the user stops", async () => {
    const controller = new AbortController();
    const waiting = waitUntilFree(
      () => Promise.resolve(withCard({ load: 1 })),
      () => {
        controller.abort();
      },
      controller.signal,
      TIMES,
    );
    await expect(waiting).rejects.toThrow("aborted");
  });
});

describe("the length of a video", () => {
  it.each([
    [4, 97],
    [5, 121],
    [takeSeconds(97), 97],
    [0.5, 49],
    [10, 241],
  ])("covers %s seconds with %i frames", (seconds, frames) => {
    expect(framesFor(seconds)).toBe(frames);
    expect((framesFor(seconds) - 1) % 8).toBe(0);
  });
});
