import { describe, expect, it, vi } from "vitest";
import { characterIdSchema } from "@packages/db/characters/character-id";
import type { FindFaces, FoundFace } from "@packages/faces/face";
import type { Reel, Shot } from "@packages/render/reel";
import { aimCamera, type SpokenShot } from "./aim-camera";

const ida = characterIdSchema.parse("11111111-1111-4111-8111-111111111111");
const tom = characterIdSchema.parse("22222222-2222-4222-8222-222222222222");

const face = (look: number, x = 0): FoundFace => ({
  box: { height: 0.1, width: 0.1, x, y: 0.2 },
  descriptor: new Float32Array([look]),
});

const FOUND: Record<string, FoundFace[]> = {
  "ida-sheet": [face(0)],
  picture: [face(1, 0.7), face(0, 0.1)],
  "tom-sheet": [face(1)],
};

const shot = (image: string, video?: string): Shot => ({
  image,
  lines: [],
  motion: "static",
  video,
});

const reel = (...shots: Shot[]): Reel => ({
  card: { title: "Follow" },
  language: "en",
  shots,
});

const people = [
  { id: ida, sheets: ["ida-sheet"] },
  { id: tom, sheets: ["tom-sheet"] },
];

describe("aimCamera", () => {
  it("gives each line the face of its speaker and looks at a sheet once", async () => {
    const findFaces = vi.fn<FindFaces>((file) => Promise.resolve(FOUND[file] ?? []));
    const spoken: SpokenShot[] = [
      { people, speakers: [ida, null, tom] },
      { people, speakers: [tom] },
    ];

    const { shots } = await aimCamera(
      reel(shot("picture"), shot("picture")),
      spoken,
      findFaces,
      new AbortController().signal,
    );

    expect(shots[0]?.faces?.map((found) => found?.x ?? null)).toEqual([0.1, null, 0.7]);
    expect(shots[1]?.faces?.map((found) => found?.x)).toEqual([0.7]);
    expect(findFaces).toHaveBeenCalledTimes(3);
  });

  it("leaves a shot that is a video or has no speaker as it is", async () => {
    const findFaces = vi.fn<FindFaces>(() => Promise.resolve([]));
    const shots = [shot("picture", "take.mp4"), shot("picture")];

    const aimed = await aimCamera(
      reel(...shots),
      [
        { people, speakers: [ida] },
        { people, speakers: [null] },
      ],
      findFaces,
      new AbortController().signal,
    );

    expect(aimed.shots).toEqual(shots);
    expect(findFaces).not.toHaveBeenCalled();
  });
});
