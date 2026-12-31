import { describe, expect, it } from "vitest";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import type { SavedShot } from "@packages/db/scripts/query";
import { shotIdSchema } from "@packages/db/scripts/script-id";
import {
  canMergeTalkingShots,
  checkTalkingPicture,
  isClosedOrKissingPicture,
  planShotContinuity,
  type ContinuityShot,
} from "./take-continuity";

const PIC_A = pictureNameSchema.parse("11111111-1111-4111-8111-111111111111.png");
const PIC_B = pictureNameSchema.parse("22222222-2222-4222-8222-222222222222.png");

const makeShot = (
  id: string,
  picture: typeof PIC_A | null,
  motion: ContinuityShot["motion"] = "static",
  overrides: Partial<SavedShot> = {},
): ContinuityShot => {
  const shotId = shotIdSchema.parse(id);
  const shot: SavedShot = {
    characters: [],
    cropX: null,
    cropY: null,
    cropZoom: null,
    flashbackCaption: "",
    framing: "wide",
    id: shotId,
    isFlashback: false,
    lines: [],
    motion,
    movement: "",
    onScreen: null,
    picture: "Wide shot of a living room",
    reusePictureOf: null,
    reuseShotId: null,
    sfx: "none",
    usesPicture: false,
    ...overrides,
  };
  return { isPicture: shot.usesPicture, motion, picture, shot, title: id };
};

describe("take continuity", () => {
  it("chains consecutive split clips of the same picture without mixing S and SE", () => {
    const s1 = makeShot("00000000-0000-4000-8000-000000000001", PIC_A, "push_in");
    const s2 = makeShot("00000000-0000-4000-8000-000000000002", PIC_A, "static");
    const s3 = makeShot("00000000-0000-4000-8000-000000000003", PIC_A, "push_in");

    const plan = planShotContinuity([s1, s2, s3]);
    expect(plan.map(({ mode }) => mode)).toEqual(["SE", "SE", "SE"]);
    expect(plan[0]?.chainsFrom).toBeNull();
    expect(plan[1]?.chainsFrom?.shotId).toBe(s1.shot.id);
    expect(plan[2]?.chainsFrom?.shotId).toBe(s2.shot.id);
  });

  it("keeps an all-push_in group in S mode and still chains each next clip", () => {
    const s1 = makeShot("00000000-0000-4000-8000-000000000001", PIC_A, "push_in");
    const s2 = makeShot("00000000-0000-4000-8000-000000000002", PIC_A, "push_in");
    const s3 = makeShot("00000000-0000-4000-8000-000000000003", PIC_B, "static");

    const plan = planShotContinuity([s1, s2, s3]);
    expect(plan.map(({ mode }) => mode)).toEqual(["S", "S", "SE"]);
    expect(plan[0]?.chainsFrom).toBeNull();
    expect(plan[1]?.chainsFrom?.shotId).toBe(s1.shot.id);
    expect(plan[2]?.chainsFrom).toBeNull();
  });

  it("does not chain across a crop change", () => {
    const wide = makeShot("00000000-0000-4000-8000-000000000001", PIC_A, "static");
    const close = makeShot("00000000-0000-4000-8000-000000000002", PIC_A, "push_in", {
      framing: "closeup",
    });

    const plan = planShotContinuity([wide, close]);
    expect(plan[0]).toEqual({ chainsFrom: null, mode: "SE" });
    expect(plan[1]).toEqual({ chainsFrom: null, mode: "S" });
  });

  it("rejects kissing or closed-mouth pictures for talking clips", () => {
    expect(isClosedOrKissingPicture("A couple kissing in the living room")).toBe(true);
    expect(isClosedOrKissingPicture("Close-up, lips pressed together")).toBe(true);
    expect(isClosedOrKissingPicture("Wide shot with mouth closed")).toBe(true);
    expect(isClosedOrKissingPicture("Couple standing face to face talking softly")).toBe(false);

    expect(checkTalkingPicture("A couple in a passionate kiss")).toContain("kissing");
    expect(checkTalkingPicture("A woman standing by the window")).toBeNull();
  });

  it("flags split talking clips of the same frame that fit inside the length limit", () => {
    const s1 = {
      ...makeShot("00000000-0000-4000-8000-000000000001", PIC_A),
      isTalking: true,
      seconds: 4.8,
    };
    const s2 = {
      ...makeShot("00000000-0000-4000-8000-000000000002", PIC_A),
      isTalking: true,
      seconds: 4.1,
    };

    expect(canMergeTalkingShots([s1, s2])).toBe(true);
    expect(
      canMergeTalkingShots([
        { ...s1, seconds: 6 },
        { ...s2, seconds: 5 },
      ]),
    ).toBe(false);
    expect(canMergeTalkingShots([{ ...s1, isTalking: false }, s2])).toBe(false);
    expect(canMergeTalkingShots([s1, { ...s2, picture: PIC_B }])).toBe(false);
  });
});
