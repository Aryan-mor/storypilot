import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { episodeIdSchema } from "@packages/db/episodes/episode-id";
import { findVideo, keepVideo } from "./video-files";

const EPISODE = episodeIdSchema.parse("3f0c4b1e-8f3a-4c57-9f0e-2d7b8a6c5e41");

let videos: string;

beforeEach(async () => {
  videos = await mkdtemp(path.join(tmpdir(), "storypilot-videos-"));
  await mkdir(path.join(videos, EPISODE));
});

afterEach(async () => {
  await rm(videos, { force: true, recursive: true });
});

const put = (name: string): Promise<void> => writeFile(path.join(videos, EPISODE, name), name);

it("never returns the other language, and still finds a legacy source file", async () => {
  await put("abc.mp4");
  await put("fa-def.mp4");
  expect(await findVideo(videos, EPISODE, "abc", "en", true)).toMatchObject({ key: "abc" });
  expect(await findVideo(videos, EPISODE, "abc", "fa", false)).toMatchObject({ key: "def" });
  expect((await findVideo(videos, EPISODE, "abc", "en", true))?.path).toContain("abc.mp4");
});

it("keeps the English video when a Persian one is made", async () => {
  await put("en-old.mp4");
  const finished = path.join(videos, "new.mp4");
  await writeFile(finished, "fa");
  await keepVideo(videos, EPISODE, "new", finished, "fa", false);
  expect((await readdir(path.join(videos, EPISODE))).toSorted()).toEqual([
    "en-old.mp4",
    "fa-new.mp4",
  ]);
});
