import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { deleteEpisode, insertEpisode } from "@packages/db/episodes/query";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import { insertProject } from "@packages/db/projects/query";
import { findScript } from "@packages/db/scripts/query";
import { insertStory, setStoryStyle } from "@packages/db/stories/query";
import type { Clip } from "@packages/render/clip";
import { SAMPLE_RATE } from "@packages/render/format";
import { LINE_LOUDNESS_LUFS, LINE_TRUE_PEAK_DB, QUIET_OFFSET_LU } from "@packages/render/loudness";
import type { renderReel } from "@packages/render/render-reel";
import { mustFindEpisode } from "../episodes/must-find-episode";
import { createFlowQueue } from "../flow-video/flow-queue";
import { saveFlowScenes } from "../flow-video/scenes";
import { readCast } from "../scripts/cast";
import { keepScript } from "../scripts/keep-script";
import { resolveLooks } from "../scripts/known-looks";
import { readKnownPlaces, resolvePlaces } from "../scripts/known-places";
import { approveEpisodeScript } from "../scripts/write-script";
import { approvePictures, keepDrawing, keyOf, listDrawable } from "../storyboard/storyboard";
import type { CutRecording } from "../voice/check-recording";
import { createVoiceRecorder } from "../voice/recorder";
import { approveRecordings, listVoiceParts } from "../voice/voice-parts";
import { collectReel } from "./collect-reel";
import { createVideoMaker, type VideoMaker } from "./video-maker";

const MIGRATIONS = path.resolve(import.meta.dirname, "../../../db/migrations");

const render = vi.fn<typeof renderReel>();
const cut = vi.fn<CutRecording>();

let db: Database;
let episodeId: EpisodeId;
let folder: string;
let maker: VideoMaker;
let videos: string;

const clipsOf: CutRecording = (_audio, lines) =>
  Promise.resolve(
    lines.map((text): Clip => ({ samples: new Float32Array(1), spans: [], style: "", text })),
  );

const renderWell: typeof renderReel = async (_reel, _voice, { output }, options) => {
  options?.onPiece?.(1, 1);
  await writeFile(output, "video");
};

const line = (text: string) => ({ speaker: null, style: "calm", text });
const shot = (picture: string, ...texts: string[]) => ({
  characters: [],
  lines: texts.map(line),
  motion: "static" as const,
  picture,
});

/** Nine narrator lines, so that the recorder has one part that spans both shots. */
const writeScript = (question = "What now?"): void => {
  const resolved = resolveLooks(
    readCast(db, episodeId),
    resolvePlaces(readKnownPlaces(db, episodeId), {
      hook: "A letter",
      looks: [],
      options: ["Open it", "Burn it"],
      places: [{ description: "A small bakery", name: "bakery" }],
      question,
      scenes: [
        {
          place: "bakery",
          shots: [shot("A door", "One"), shot("A letter", "Two", "Three")],
          time: "dawn",
        },
      ],
    }),
  );
  keepScript(db, episodeId, { idea: "A letter", language: "en" }, resolved);
  const id = findScript(db, episodeId)?.id;
  if (id) {
    approveEpisodeScript(db, episodeId, id);
  }
};

const draw = (kind: "place" | "shot"): void => {
  for (const { drawing, id } of listDrawable(db, episodeId).filter((item) => item.kind === kind)) {
    if (!drawing) {
      continue;
    }
    const picture = pictureNameSchema.parse(`${randomUUID()}.png`);
    keepDrawing(db, episodeId, drawing, picture);
    approvePictures(db, episodeId, [{ itemId: id, picture }]);
  }
};

const record = async (isEndCardOnly = false): Promise<void> => {
  const recorder = createVoiceRecorder({
    cut,
    db,
    folder: path.join(folder, "recordings"),
    onChange: () => undefined,
    speak: ({ lines }, _signal, onRecording) =>
      onRecording({ audio: new Uint8Array([1]), lines, mediaType: "audio/wav" }),
  });
  recorder.record(episodeId);
  await vi.waitFor(() => {
    expect(recorder.state().state).not.toBe("recording");
  });
  const heard = listVoiceParts(db, episodeId).flatMap(({ key, recording }) =>
    recording ? [{ key, recordingId: recording.id }] : [],
  );
  approveRecordings(db, episodeId, isEndCardOnly ? heard.slice(-1) : heard);
};

const prepare = async (): Promise<void> => {
  writeScript();
  draw("place");
  draw("shot");
  await record();
};

const makeVideo = async (): Promise<void> => {
  expect(maker.make(episodeId)).toEqual({ ok: true });
  await vi.waitFor(async () => {
    const { job } = await maker.read(episodeId);
    expect(job.state).not.toBe("making");
  });
};

const workFolders = async () =>
  (await readdir(videos).catch(() => [])).filter((name) => name.startsWith("work-"));

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "storypilot-video-"));
  videos = path.join(folder, "videos");
  db = openDatabase(":memory:", MIGRATIONS);
  const project = insertProject(db, "Bakery");
  episodeId = insertEpisode(db, insertStory(db, project.id, "The letter").id).id;
  render.mockReset().mockImplementation(renderWell);
  cut.mockReset().mockImplementation(clipsOf);
  maker = createVideoMaker({
    cut,
    db,
    folders: {
      fonts: path.join(folder, "fonts"),
      pictures: path.join(folder, "pictures"),
      recordings: path.join(folder, "recordings"),
      videos,
    },
    onChange: () => undefined,
    render,
  });
});

afterEach(async () => {
  maker.stop();
  closeDatabase(db);
  await rm(folder, { force: true, maxRetries: 3, recursive: true });
});

it("says what is missing", async () => {
  expect((await maker.read(episodeId)).missing).toEqual(["Approve the script first"]);
  writeScript();
  expect((await maker.read(episodeId)).missing).toEqual([
    "Approve the pictures of: Shot 1; Shot 2",
    "Approve the recordings of: Scene 1; Vote",
  ]);
  expect(maker.make(episodeId)).toMatchObject({ ok: false });
  expect(render).not.toHaveBeenCalled();
});

it("keeps the video key words of a question ending", async () => {
  await prepare();
  const script = findScript(db, episodeId);
  if (!script) {
    throw new Error("No script");
  }
  const pictures = listDrawable(db, episodeId)
    .filter(({ kind }) => kind === "shot")
    .flatMap(({ picture }) => (picture ? [picture] : []));
  const parts = listVoiceParts(db, episodeId);
  const shots = script.scenes.flatMap(({ shots: ofScene }) => ofScene);
  const words = [
    "video",
    "en",
    "line-loudness",
    String(LINE_LOUDNESS_LUFS),
    String(QUIET_OFFSET_LU),
    String(LINE_TRUE_PEAK_DB),
    script.hook,
    script.question,
    ...script.options,
    "style",
    "fast",
    "150",
    "tense",
    "band",
    ...shots.map(({ cropX, cropY, cropZoom, framing, lines, motion, sfx }) =>
      [
        motion,
        String(lines.length),
        framing,
        String(cropX ?? ""),
        String(cropY ?? ""),
        String(cropZoom ?? ""),
        "",
        sfx,
      ].join("|"),
    ),
    ...parts.map(({ recording }) => recording?.id ?? ""),
  ];
  expect(collectReel(db, episodeId, path.join(folder, "pictures")).ready?.key).toBe(
    keyOf(words, pictures),
  );
});

it("gives each shot the clips of its lines, also when one part speaks several shots", async () => {
  await prepare();
  await makeVideo();

  const [reel, voice] = render.mock.calls[0] ?? [];
  expect(voice?.shots.map((clips) => clips.map(({ text }) => text))).toEqual([
    ["One"],
    ["Two", "Three"],
  ]);
  expect(voice?.shots.map((clips) => clips.map(({ style }) => style))).toEqual([
    ["calm"],
    ["calm", "calm"],
  ]);
  expect(voice?.card.text).toContain("What now?");
  expect(voice?.card.style).toBe("friendly and lively, inviting viewers to vote");
  expect(
    reel && "options" in reel.card ? reel.card.options.map(({ action }) => action) : [],
  ).toEqual(["comment", "comment"]);
  const { video } = await maker.read(episodeId);
  expect(video).toMatchObject({ isCurrent: true });
  expect(await maker.find(episodeId)).toMatchObject({ key: video?.key });
  expect(await workFolders()).toEqual([]);
});

it("keeps the old video, as not current, until a new one replaces it", async () => {
  await prepare();
  await makeVideo();
  const before = (await maker.read(episodeId)).video;

  writeScript("And then?");
  await record();
  expect((await maker.read(episodeId)).video).toEqual({ ...before, isCurrent: false });

  await makeVideo();
  const after = (await maker.read(episodeId)).video;
  expect(after?.isCurrent).toBe(true);
  expect(after?.key).not.toBe(before?.key);
  expect(await readdir(path.join(videos, episodeId))).toEqual([`en-${after?.key ?? ""}.mp4`]);
});

it("does not treat the English video as the Persian one", async () => {
  await prepare();
  await makeVideo();
  expect((await maker.read(episodeId, "en")).video?.isCurrent).toBe(true);
  expect((await maker.read(episodeId, "fa")).video).toBeNull();
  expect(await maker.find(episodeId, "fa")).toBeUndefined();
});

it("leaves no work folder after a failure or a stop", async () => {
  await prepare();
  render.mockRejectedValueOnce(new Error("ffmpeg failed"));
  await makeVideo();
  expect((await maker.read(episodeId)).job).toMatchObject({ problem: "ffmpeg failed" });
  expect(await workFolders()).toEqual([]);

  const started = Promise.withResolvers<null>();
  render.mockImplementationOnce((_reel, _voice, _paths, options) => {
    started.resolve(null);
    return new Promise((_resolve, reject) => {
      options?.signal?.addEventListener("abort", () => {
        reject(new Error("stopped"));
      });
    });
  });
  maker.make(episodeId);
  await started.promise;
  maker.stop();
  expect((await maker.read(episodeId)).job).toEqual({ state: "idle" });
  await vi.waitFor(async () => {
    expect(await workFolders()).toEqual([]);
  });
});

it("makes no file for an episode that was deleted meanwhile", async () => {
  await prepare();
  render.mockImplementationOnce(async (reel, voice, paths, options) => {
    deleteEpisode(db, episodeId);
    await renderWell(reel, voice, paths, options);
  });
  maker.make(episodeId);
  await vi.waitFor(async () => {
    expect(await workFolders()).toEqual([]);
    expect(render).toHaveBeenCalled();
  });
  expect(await readdir(videos)).toEqual([]);
});

it("marks a recording that turns out unclear, and names the part", async () => {
  await prepare();
  cut.mockResolvedValueOnce(undefined);
  await makeVideo();

  expect((await maker.read(episodeId)).job).toMatchObject({
    problem: "The lines of Scene 1 cannot be told apart. Record it again.",
  });
  expect(listVoiceParts(db, episodeId)[0]?.recording?.isUnclear).toBe(true);
});

it("makes a video that stays within the story maximum", async () => {
  await prepare();
  await makeVideo();
  expect((await maker.read(episodeId)).job).toEqual({ state: "idle" });
  expect((await maker.read(episodeId)).video?.isCurrent).toBe(true);
});

it("refuses a video that is longer than the story maximum", async () => {
  cut.mockImplementation((_audio, lines) =>
    Promise.resolve(
      lines.map((text): Clip => ({
        samples: new Float32Array(SAMPLE_RATE * 50),
        spans: [],
        style: "",
        text,
      })),
    ),
  );
  await prepare();
  await makeVideo();
  expect((await maker.read(episodeId)).job).toMatchObject({
    problem: expect.stringContaining("This story allows at most 180 seconds") as string,
    state: "failed",
  });
  expect(render).not.toHaveBeenCalled();
  expect((await maker.read(episodeId)).video).toBeNull();
});

const addFlowScene = async (covered = 1): Promise<VideoMaker> => {
  const clips = path.join(folder, "flow");
  const pictures = path.join(folder, "pictures");
  const shots = findScript(db, episodeId)?.scenes.flatMap((scene) => scene.shots) ?? [];
  const frame = { bytes: new Uint8Array([1]), mediaType: "image/png" as const };
  await saveFlowScenes(db, pictures, episodeId, [
    {
      prompt: "The door opens",
      shotIds: shots.slice(0, covered).map(({ id }) => id),
      startFrame: frame,
    },
  ]);
  const queue = createFlowQueue({
    clips,
    db,
    onChange: () => undefined,
    pictures,
    probe: () => Promise.resolve({ hasAudio: true, seconds: 8 }),
    source: {
      cancel: () => Promise.resolve(),
      check: () => Promise.resolve("app"),
      run: () => Promise.reject(new Error("no Flow here")),
    },
  });
  await writeFile(path.join(folder, "own.mp4"), "video");
  await queue.attach(
    queue.read(episodeId).scenes[0]?.id ?? ("" as never),
    path.join(folder, "own.mp4"),
  );
  return createVideoMaker({
    cut,
    db,
    folders: {
      clips,
      fonts: folder,
      pictures,
      recordings: path.join(folder, "recordings"),
      videos,
    },
    onChange: () => undefined,
    prepare: () =>
      Promise.resolve({
        frames: 192,
        samples: new Float32Array(8 * SAMPLE_RATE),
        spans: [{ end: SAMPLE_RATE, start: 0 }],
      }),
    render,
  });
};

it("uses the clip of a Flow scene with its own sound in place of its shots", async () => {
  await prepare();
  const withClips = await addFlowScene();

  withClips.make(episodeId);
  await vi.waitFor(() => {
    expect(render).toHaveBeenCalled();
  });

  const [reel, voice] = render.mock.calls[0] ?? [];
  expect(reel?.fps).toBe(24);
  expect(reel?.shots.map(({ clipFrames, lines }) => [clipFrames, lines])).toEqual([
    [192, ["One"]],
    [undefined, ["Two", "Three"]],
  ]);
  expect(reel?.shots[0]?.video).toContain("flow-1.mp4");
  expect(voice?.shots.map((clips) => clips.map(({ text }) => text))).toEqual([
    ["One"],
    ["Two", "Three"],
  ]);
  expect(voice?.shots[0]?.[0]?.samples).toHaveLength(8 * SAMPLE_RATE);
});

it("makes the video from the pictures when the camera follows the speaker", async () => {
  await prepare();
  const withClips = await addFlowScene();
  const { storyId } = mustFindEpisode(db, episodeId);
  setStoryStyle(db, storyId, { followSpeaker: true });

  withClips.make(episodeId);
  await vi.waitFor(() => {
    expect(render).toHaveBeenCalled();
  });

  const [reel] = render.mock.calls[0] ?? [];
  expect(reel?.shots.map(({ lines, video }) => [video, lines])).toEqual([
    [undefined, ["One"]],
    [undefined, ["Two", "Three"]],
  ]);
});

it("needs no picture and no recording for the shots that clips cover", async () => {
  writeScript();
  await record(true);
  const withClips = await addFlowScene(2);
  expect((await withClips.read(episodeId)).missing).toEqual([]);

  withClips.make(episodeId);
  await vi.waitFor(() => {
    expect(render).toHaveBeenCalled();
  });

  const [reel, voice] = render.mock.calls[0] ?? [];
  expect(reel?.shots.map(({ lines }) => lines)).toEqual([["One", "Two", "Three"]]);
  expect(voice?.shots).toHaveLength(1);
});

it("sees a video as outdated when the words inside a clip change", async () => {
  writeScript();
  await record(true);
  await addFlowScene(2);
  const keyNow = (): string | undefined =>
    collectReel(
      db,
      episodeId,
      path.join(folder, "pictures"),
      undefined,
      undefined,
      undefined,
      path.join(folder, "flow"),
    ).ready?.key;
  const before = keyNow();

  db.$client.prepare("update shot_lines set text = 'Uno' where text = 'One'").run();

  expect(before).toBeDefined();
  expect(keyNow()).not.toBe(before);
});
