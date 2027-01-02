import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
import { runFfmpeg } from "@packages/render/ffmpeg";
import { createDetector } from "./detect-faces";
import { createFaceFinder } from "./find-faces";

const require = createRequire(import.meta.url);
const folderOf = (name: string): string => path.dirname(require.resolve(`${name}/package.json`));

let folder: string;

beforeAll(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "faces-"));
});

afterAll(async () => {
  await rm(folder, { force: true, recursive: true });
});

it("loads its models and finds no face in an empty picture", async () => {
  const picture = path.join(folder, "empty.png");
  await runFfmpeg(["-f", "lavfi", "-i", "color=c=gray:s=270x480", "-frames:v", "1", picture]);
  const findFaces = createFaceFinder(
    createDetector({
      modelDir: path.join(folderOf("@vladmandic/face-api"), "model"),
      wasmDir: path.join(folderOf("@tensorflow/tfjs-backend-wasm"), "dist"),
    }),
  );

  await expect(findFaces(picture, "screen")).resolves.toEqual([]);
  await expect(findFaces(picture, "whole")).resolves.toEqual([]);
}, 120_000);
