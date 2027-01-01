import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ShotId } from "@packages/db/scripts/script-id";
import { createTestEpisode, testShot, type TestEpisode } from "../takes/test-episode";
import { coverageProblems } from "./coverage";
import { saveFlowScenes } from "./scenes";

const FRAME = { bytes: new Uint8Array([1, 2, 3]), mediaType: "image/png" as const };

let test: TestEpisode;
let folder: string;
let shots: ShotId[];

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "scenes-"));
  test = createTestEpisode();
  test.save(
    testShot("A door", [test.ida], test.ida),
    testShot("A hall", [test.tom], test.tom),
    testShot("A street", [], null),
  );
  shots = test.shots().map(({ id }) => id);
});

afterEach(async () => {
  test.db.$client.close();
  await rm(folder, { force: true, recursive: true });
});

const save = (...scenes: Parameters<typeof saveFlowScenes>[3]) =>
  saveFlowScenes(test.db, folder, test.episode.id, scenes);

describe("saveFlowScenes", () => {
  it("keeps the id and what is left out of a scene that exists", async () => {
    const [scene] = await save({ prompt: "One", shotIds: shots.slice(0, 2), startFrame: FRAME });

    const [changed] = await save({ id: scene?.id, prompt: "Two", trimEndSeconds: 6 });

    expect(changed).toMatchObject({
      id: scene?.id,
      prompt: "Two",
      seconds: 8,
      shotIds: shots.slice(0, 2),
      startFrame: scene?.startFrame,
      trimEndSeconds: 6,
    });
  });

  it("asks for a start frame while the first shot has no approved picture", async () => {
    await expect(save({ prompt: "One", shotIds: shots.slice(0, 1) })).rejects.toThrow(
      "start frame",
    );
  });

  it("refuses scenes that do not follow the script", async () => {
    const [first = "", , third = ""] = shots;
    const scene = (ids: string[]) => ({ prompt: "x", shotIds: ids as ShotId[], startFrame: FRAME });

    await expect(save(scene([first, third]))).rejects.toThrow("do not follow each other");
    await expect(save(scene([third]), scene([first]))).rejects.toThrow("Scene 2");
  });
});

describe("coverageProblems", () => {
  it("finds shots that a rewrite removed", () => {
    const [first = shots[0], second] = shots;

    expect(coverageProblems([], [{ shotIds: first && second ? [first, second] : [] }])).toEqual([
      expect.stringContaining("not in the script"),
    ]);
  });
});
