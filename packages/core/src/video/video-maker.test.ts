import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { closeDatabase, openDatabase, type Database } from "@packages/db/database";
import type { EpisodeId } from "@packages/db/episodes/episode-id";
import { deleteEpisode, describeEpisode, insertEpisode } from "@packages/db/episodes/query";
import { pictureNameSchema } from "@packages/db/pictures/picture-name";
import { insertProject } from "@packages/db/projects/query";
import { findScript } from "@packages/db/scripts/query";
import { insertStory } from "@packages/db/stories/query";
import type { Clip } from "@packages/render/clip";
import type { renderReel } from "@packages/render/render-reel";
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
  Promise.resolve(lines.map((text): Clip => ({ samples: new Int16Array(1), spans: [], text })));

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
const writeScript = (
  question = "What now?",
  ending: "end_of_story" | "question" | "to_be_continued" = "question",
  language: "en" | "fa" = "en",
): void => {
  const resolved = resolveLooks(
    readCast(db, episodeId),
    resolvePlaces(readKnownPlaces(db, episodeId), {
      ending,
      hook: "A letter",
      looks: [],
      options: ending === "question" ? ["Open it", "Burn it"] : [],
      places: [{ description: "A small bakery", name: "bakery" }],
      question: ending === "question" ? question : "",
      scenes: [
        {
          place: "bakery",
          shots: [shot("A door", "One"), shot("A letter", "Two", "Three")],
          time: "dawn",
        },
      ],
    }),
  );
  keepScript(
    db,
    episodeId,
    { ending, idea: language === "fa" ? "نامه" : "A letter", language },
    resolved,
  );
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

const record = async (): Promise<void> => {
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
  approveRecordings(db, episodeId, heard);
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
    script.hook,
    script.question,
    ...script.options,
    ...shots.map(({ lines, motion }) => `${motion} ${String(lines.length)}`),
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
  expect(voice?.card.text).toContain("What now?");
  expect(
    reel && "options" in reel.card ? reel.card.options.map(({ action }) => action) : [],
  ).toEqual(["comment", "comment"]);
  const { video } = await maker.read(episodeId);
  expect(video).toMatchObject({ isCurrent: true });
  expect(await maker.find(episodeId)).toMatchObject({ key: video?.key });
  expect(await workFolders()).toEqual([]);
});

it("treats a continuation video made with the old title-only card as outdated", async () => {
  writeScript("What now?", "to_be_continued");
  draw("place");
  draw("shot");
  await record();
  const script = findScript(db, episodeId);
  if (!script) {
    throw new Error("No script");
  }
  const pictures = listDrawable(db, episodeId)
    .filter(({ kind }) => kind === "shot")
    .flatMap(({ picture }) => (picture ? [picture] : []));
  const parts = listVoiceParts(db, episodeId);
  const shots = script.scenes.flatMap(({ shots: ofScene }) => ofScene);
  const current = collectReel(db, episodeId, path.join(folder, "pictures")).ready?.key;
  const oldKey = keyOf(
    [
      "video",
      "en",
      script.hook,
      "to_be_continued",
      "To be continued",
      ...shots.map(({ lines, motion }) => `${motion} ${String(lines.length)}`),
      ...parts.map(({ recording }) => recording?.id ?? ""),
    ],
    pictures,
  );
  expect(current).toBe(
    keyOf(
      [
        "video",
        "en",
        script.hook,
        "to_be_continued",
        "To be continued",
        'For the next episode, comment: "MORE"',
        ...shots.map(({ lines, motion }) => `${motion} ${String(lines.length)}`),
        ...parts.map(({ recording }) => recording?.id ?? ""),
      ],
      pictures,
    ),
  );
  expect(current).not.toBe(oldKey);
  expect(parts.at(-1)?.lines[0]?.text).toBe("To be continued. For the next episode, comment MORE.");

  const videosFolder = path.join(videos, episodeId);
  await mkdir(videosFolder, { recursive: true });
  await writeFile(path.join(videosFolder, `en-${oldKey}.mp4`), "old");
  expect((await maker.read(episodeId)).video).toMatchObject({ isCurrent: false, key: oldKey });
});

it("treats a Persian continuation video made with the old title-only card as outdated", async () => {
  describeEpisode(db, episodeId, { idea: "نامه", language: "fa" });
  writeScript("What now?", "to_be_continued", "fa");
  draw("place");
  draw("shot");
  await record();
  const script = findScript(db, episodeId);
  if (!script) {
    throw new Error("No script");
  }
  const pictures = listDrawable(db, episodeId)
    .filter(({ kind }) => kind === "shot")
    .flatMap(({ picture }) => (picture ? [picture] : []));
  const parts = listVoiceParts(db, episodeId);
  const shots = script.scenes.flatMap(({ shots: ofScene }) => ofScene);
  const current = collectReel(db, episodeId, path.join(folder, "pictures")).ready?.key;
  const oldKey = keyOf(
    [
      "video",
      "fa",
      script.hook,
      "to_be_continued",
      "ادامه دارد",
      ...shots.map(({ lines, motion }) => `${motion} ${String(lines.length)}`),
      ...parts.map(({ recording }) => recording?.id ?? ""),
    ],
    pictures,
  );
  expect(current).toBe(
    keyOf(
      [
        "video",
        "fa",
        script.hook,
        "to_be_continued",
        "ادامه دارد",
        "برای قسمت بعد کامنت کن: ادامه",
        ...shots.map(({ lines, motion }) => `${motion} ${String(lines.length)}`),
        ...parts.map(({ recording }) => recording?.id ?? ""),
      ],
      pictures,
    ),
  );
  expect(current).not.toBe(oldKey);
  expect(parts.at(-1)?.lines[0]?.text).toBe("ادامه دارد. برای قسمت بعد کامنت کن: ادامه.");

  const videosFolder = path.join(videos, episodeId);
  await mkdir(videosFolder, { recursive: true });
  await writeFile(path.join(videosFolder, `fa-${oldKey}.mp4`), "old");
  expect((await maker.read(episodeId)).video).toMatchObject({ isCurrent: false, key: oldKey });
});

it("keeps the end-of-story video key without an invitation", async () => {
  writeScript("What now?", "end_of_story");
  draw("place");
  draw("shot");
  await record();
  const script = findScript(db, episodeId);
  if (!script) {
    throw new Error("No script");
  }
  const pictures = listDrawable(db, episodeId)
    .filter(({ kind }) => kind === "shot")
    .flatMap(({ picture }) => (picture ? [picture] : []));
  const parts = listVoiceParts(db, episodeId);
  const shots = script.scenes.flatMap(({ shots: ofScene }) => ofScene);
  expect(parts.at(-1)?.lines[0]?.text).toBe("The End");
  expect(collectReel(db, episodeId, path.join(folder, "pictures")).ready?.key).toBe(
    keyOf(
      [
        "video",
        "en",
        script.hook,
        "end_of_story",
        "The End",
        ...shots.map(({ lines, motion }) => `${motion} ${String(lines.length)}`),
        ...parts.map(({ recording }) => recording?.id ?? ""),
      ],
      pictures,
    ),
  );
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
