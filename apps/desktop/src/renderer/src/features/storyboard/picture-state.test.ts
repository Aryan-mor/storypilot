import { describe, expect, it } from "vitest";
import type { StoryboardItem } from "@packages/core/storyboard/storyboard";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import { drawBlockerOf, isDrawable, toApprove } from "./picture-state";
import { testItem } from "./test-item";

const PICTURE = "00000000-0000-4000-8000-000000000002.png";
const WAITING = "Approve the main picture of scene 1 first";

const drawn = (change: Partial<StoryboardItem> = {}): StoryboardItem =>
  testItem({ picture: pictureNameSchema.parse(PICTURE), ...change });

describe("pictures that wait for a main picture", () => {
  it("cannot be drawn or made again", () => {
    const waiting = testItem({ drawWaitingFor: WAITING });

    expect(isDrawable(waiting)).toBe(false);
    expect(drawBlockerOf(waiting)).toBe(WAITING);
  });

  it("can still be approved when they have a picture", () => {
    expect(toApprove([drawn({ drawWaitingFor: WAITING })])).toHaveLength(1);
  });

  it("do not hold back the approval of the others", () => {
    expect(toApprove([testItem({ drawWaitingFor: WAITING }), drawn()])).toHaveLength(1);
  });

  it("are not approved while something else is missing", () => {
    expect(toApprove([drawn({ waitingFor: "Approve the script first" })])).toEqual([]);
    expect(toApprove([testItem(), drawn()])).toEqual([]);
  });
});
