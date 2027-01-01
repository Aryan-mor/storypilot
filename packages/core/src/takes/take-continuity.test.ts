import { describe, expect, it } from "vitest";
import { characterIdSchema } from "@packages/db/characters/character-id";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import type { SavedShot } from "@packages/db/scripts/query";
import { shotIdSchema } from "@packages/db/scripts/script-id";
import {
  canMergeTalkingShots,
  checkFixedPositions,
  checkTalkingPicture,
  isClosedOrKissingPicture,
  planShotContinuity,
  splitSequenceDuration,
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

const lineOf = (speaker: string) => ({
  speaker: characterIdSchema.parse(speaker),
  style: "calm",
  text: "Hi.",
});

describe("take continuity", () => {
  it("never chains a clip of one speaker from the last frame of another speaker", () => {
    const ida = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const tom = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const one = makeShot("00000000-0000-4000-8000-000000000001", PIC_A, "static", {
      lines: [lineOf(ida)],
    });
    const two = makeShot("00000000-0000-4000-8000-000000000002", PIC_A, "static", {
      lines: [lineOf(tom)],
    });
    const again = makeShot("00000000-0000-4000-8000-000000000003", PIC_A, "static", {
      lines: [lineOf(tom)],
    });
    const silent = makeShot("00000000-0000-4000-8000-000000000004", PIC_A, "static");
    const plan = planShotContinuity([one, two, again, silent]);
    expect(plan.map(({ chainsFrom }) => chainsFrom?.shotId ?? null)).toEqual([
      null,
      null,
      two.shot.id,
      again.shot.id,
    ]);
  });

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
    expect(isClosedOrKissingPicture("Victoria presses her lips firmly onto Damon's")).toBe(true);
    expect(isClosedOrKissingPicture("Olivia has her lips tightly closed")).toBe(true);
    expect(isClosedOrKissingPicture("Two people with lips sealed")).toBe(true);
  });

  it("detects swapped left/right positions inside the same continuous group", () => {
    const ok = checkFixedPositions([
      {
        characters: [
          { name: "Olivia", position: "left" },
          { name: "Victoria", position: "right" },
        ],
        groupKey: "1",
        sequenceId: "S01",
      },
      {
        characters: [
          { name: "Olivia", position: "left" },
          { name: "Victoria", position: "right" },
        ],
        groupKey: "1",
        sequenceId: "S03",
      },
      {
        characters: [
          { name: "Victoria", position: "left" },
          { name: "Damon", position: "right" },
        ],
        groupKey: "2",
        sequenceId: "S10",
      },
    ]);
    expect(ok).toEqual([]);

    const swapped = checkFixedPositions([
      {
        characters: [
          { name: "Olivia", position: "left" },
          { name: "Victoria", position: "right" },
        ],
        groupKey: "1",
        sequenceId: "S01",
      },
      {
        characters: [
          { name: "Victoria", position: "left" },
          { name: "Olivia", position: "right" },
        ],
        groupKey: "1",
        sequenceId: "S02",
      },
    ]);
    expect(swapped).toEqual([
      { character: "Victoria", from: "right", sequenceId: "S02", to: "left" },
      { character: "Olivia", from: "left", sequenceId: "S02", to: "right" },
    ]);
  });

  it("splits continuous durations longer than the clip limit into balanced parts", () => {
    expect(splitSequenceDuration(8.5, 10)).toEqual([8.5]);
    expect(splitSequenceDuration(12.5, 10)).toEqual([6.25, 6.25]);
    expect(splitSequenceDuration(25, 10)).toEqual([8.333, 8.333, 8.334]);
    expect(splitSequenceDuration(0, 10)).toEqual([]);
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
