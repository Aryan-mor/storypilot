import { describe, expect, it } from "vitest";
import type { SavedScene, SavedShot } from "@packages/db/scripts/query";
import { sceneIdSchema, shotIdSchema } from "@packages/db/scripts/script-id";
import { isDipBefore, type ShotEntry } from "./shot-breaks";

const shotOf = (id: string, rest: Partial<SavedShot> = {}): SavedShot => ({
  characters: [],
  cropX: null,
  cropY: null,
  cropZoom: null,
  flashbackCaption: "",
  framing: "wide",
  id: shotIdSchema.parse(id),
  isFlashback: false,
  lines: [],
  motion: "static",
  movement: "",
  onScreen: null,
  picture: "A shot",
  reusePictureOf: null,
  reuseShotId: null,
  sfx: "none",
  usesPicture: false,
  ...rest,
});

const entry = (id: number, scene: Partial<SavedScene> = {}, shot: Partial<SavedShot> = {}) => {
  const uuid = (n: number) => `00000000-0000-4000-8000-00000000000${String(n)}`;
  const entryScene: SavedScene = {
    flashbackCaption: "",
    id: sceneIdSchema.parse(uuid(id)),
    isFlashback: false,
    positions: [],
    place: "Bakery",
    shots: [],
    time: "Dawn",
    ...scene,
  };
  return { scene: entryScene, shot: shotOf(uuid(id + 5), shot) } satisfies ShotEntry;
};

describe("the dip to black between scenes", () => {
  it("dips where the place changes, and where the time changes", () => {
    expect(isDipBefore(entry(1), entry(2, { place: "Street" }))).toBe(true);
    expect(isDipBefore(entry(1), entry(2, { time: "Night" }))).toBe(true);
    expect(isDipBefore(entry(1), entry(2, { place: " bakery ", time: "DAWN" }))).toBe(false);
  });

  it("does not dip inside a scene, before the first shot, or around a flashback", () => {
    const first = entry(1);
    expect(
      isDipBefore(first, { ...first, shot: shotOf("00000000-0000-4000-8000-000000000009") }),
    ).toBe(false);
    expect(isDipBefore(undefined, entry(1))).toBe(false);
    expect(isDipBefore(entry(1), entry(2, { isFlashback: true, place: "Street" }))).toBe(false);
    expect(isDipBefore(entry(1, { isFlashback: true }), entry(2, { place: "Street" }))).toBe(false);
  });
});
