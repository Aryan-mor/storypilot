import { describe, expect, it } from "vitest";
import { testItem } from "../storyboard/test-item";
import { episodeSteps, firstOpenStep } from "./episode-steps";

type Parts = Parameters<typeof episodeSteps>[0];
type Item = Parts["storyboard"]["shots"][number];

const READY = testItem({ isReady: true });

const stepsWith = (scenes: Item[]) =>
  episodeSteps({
    posts: [],
    script: { approvedAt: new Date() },
    spokenIn: "en",
    storyboard: { people: [], places: [READY], scenes, shots: [READY] },
    takes: [],
    video: null,
    visuals: "pictures",
    voiceParts: [],
  });

describe("the step of the main pictures", () => {
  it("is not there for an episode without positions", () => {
    expect(stepsWith([]).map(({ id }) => id)).not.toContain("scenes");
  });

  it("stands between places and shots, and is open until each one is approved", () => {
    const steps = stepsWith([testItem()]);

    expect(steps.map(({ id }) => id).slice(2, 5)).toEqual(["places", "scenes", "shots"]);
    expect(firstOpenStep(steps)).toBe("scenes");
  });
});
